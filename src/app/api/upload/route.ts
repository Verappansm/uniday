import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { randomBytes } from 'crypto';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { assignGroundSeats, type StudentSeatLike } from '@/lib/seating';
import { requireRole } from '@/lib/auth';
import { badRequest, serverError, unauthorized } from '@/lib/api';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const UPLOAD_TYPES = ['ground', 'gallery', 'clubs'];

interface ExcelRow {
  school?: string;
  program?: string;
  branch?: string;
  batch?: string;
  register_no?: string;
  student_name?: string;
  program_code?: string;
  email?: string;
  phone_number?: string;
  award_type?: string;
  award_details?: string;
  rank?: string;
}

type RawExcelRow = Record<string, unknown>;

interface ImportedStudent {
  register_no: string;
  student_name: string;
  email: string;
  phone?: string;
  school: string;
  program: string;
  branch: string;
  batch: string;
  program_code: string;
  awards: { type: string; details: string }[];
  upload_order: number;
  seating_category: 'ground' | 'gallery';
  seat:
    | { type: 'Gallery' }
    | { type: 'Ground'; section?: string; row?: string; column?: number };
}

function normalizeHeader(header: string): string {
  return header
    .replace(/^\ufeff/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s./-]+/g, '_')
    .replace(/[()]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const HEADER_ALIASES: Record<string, keyof ExcelRow> = {
  school: 'school',
  school_code: 'school',
  program: 'program',
  programme: 'program',
  branch: 'branch',
  dept: 'branch',
  department: 'branch',
  batch: 'batch',
  register_no: 'register_no',
  register_number: 'register_no',
  register_no_: 'register_no',
  register_num: 'register_no',
  reg_no: 'register_no',
  reg_number: 'register_no',
  registerno: 'register_no',
  register: 'register_no',
  registration: 'register_no',
  registration_id: 'register_no',
  registration_no: 'register_no',
  registration_number: 'register_no',
  enrollment_no: 'register_no',
  enrollment_number: 'register_no',
  student_name: 'student_name',
  studentname: 'student_name',
  name: 'student_name',
  student: 'student_name',
  name_of_the_student: 'student_name',
  name_of_student: 'student_name',
  program_code: 'program_code',
  programe_code: 'program_code',
  email: 'email',
  email_id: 'email',
  mail_id: 'email',
  mail: 'email',
  phone_number: 'phone_number',
  phone_no: 'phone_number',
  phone: 'phone_number',
  mobile: 'phone_number',
  mobile_number: 'phone_number',
  award_type: 'award_type',
  award: 'award_type',
  position: 'award_type',
  rank_position: 'award_type',
  award_details: 'award_details',
  award_detail: 'award_details',
  award_name: 'award_details',
  club_name: 'award_details',
  "club name": 'award_details',
  event_name: 'award_details',
  rank: 'rank',
};

const EXCEL_FIELDS = new Set(['school', 'program', 'branch', 'batch', 'register_no', 'student_name', 'program_code', 'email', 'phone_number', 'award_type', 'award_details', 'rank']);

function normalizeRow(row: RawExcelRow): ExcelRow {
  const normalized: ExcelRow = {};

  Object.entries(row).forEach(([rawKey, value]) => {
    const normalizedKey = normalizeHeader(rawKey);
    const key = HEADER_ALIASES[normalizedKey] || (EXCEL_FIELDS.has(normalizedKey) ? normalizedKey : null);
    if (!key) return;
    normalized[key as keyof ExcelRow] = String(value ?? '').trim();
  });

  return normalized;
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireRole(request, ['admin']))) return unauthorized();

    if (Number(request.headers.get('content-length')) > MAX_FILE_BYTES + 64 * 1024) {
      return NextResponse.json({ error: 'File is larger than 5 MB' }, { status: 413 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const uploadType = String(formData.get('type') ?? '');

    if (!(file instanceof File) || file.size === 0) return badRequest('No file provided');
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'File is larger than 5 MB' }, { status: 413 });
    }
    if (!UPLOAD_TYPES.includes(uploadType)) return badRequest('Unknown upload type');
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return badRequest('Upload an .xlsx, .xls or .csv file');

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: 'buffer' });
    } catch {
      return badRequest('This file could not be read as a spreadsheet');
    }
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json<RawExcelRow>(sheet, { defval: '' });
    const normalizedRows: ExcelRow[] = rawData.map(normalizeRow);

    let skippedMissingRegister = 0;
    let skippedMissingName = 0;
    let rankOnlyRows = 0;

    // Merge duplicates by register_no, preserving first-seen order
    const studentMap = new Map<string, ImportedStudent>();
    let uploadOrderCounter = 1;

    for (const row of normalizedRows) {
      const regNo = String(row.register_no || '').trim();
      const studentName = String(row.student_name || '').trim();
      const hasRank = String(row.rank || '').trim().length > 0;

      if (!regNo) {
        skippedMissingRegister += 1;
        if (hasRank) rankOnlyRows += 1;
        continue;
      }

      if (!studentName) {
        skippedMissingName += 1;
        continue;
      }

      if (studentMap.has(regNo)) {
        // Merge awards
        const existing = studentMap.get(regNo);
        const derivedAwardType = row.award_type || (row.rank ? 'merit' : '');
        const derivedAwardDetails =
          row.award_details || (row.rank ? `Rank ${String(row.rank).trim()}` : '');

        if (existing && derivedAwardType && derivedAwardDetails) {
          existing.awards.push({
            type: derivedAwardType.trim(),
            details: derivedAwardDetails.trim(),
          });
        }
      } else {
          const derivedAwardType = row.award_type || (row.rank ? 'merit' : uploadType === 'clubs' ? 'club' : '');
          const derivedAwardDetails =
            row.award_details || (row.rank ? `Rank ${String(row.rank).trim()}` : uploadType === 'clubs' ? 'club' : '');

          const student: ImportedStudent = {
            register_no: regNo,
            student_name: studentName,
            email: (row.email || '').trim(),
            phone: (row.phone_number || '').trim() || undefined,
            school: (row.school || '').trim(),
            program: (row.program || '').trim(),
            branch: (row.branch || '').trim(),
            batch: (row.batch || '').trim(),
            program_code: (row.program_code || '').trim(),
            awards:
              derivedAwardType || derivedAwardDetails
              ? [{ type: derivedAwardType.trim(), details: derivedAwardDetails.trim() }]
              : [],
          upload_order: uploadOrderCounter++,
          seating_category: uploadType === 'gallery' ? 'gallery' : 'ground',
          seat: uploadType === 'gallery'
            ? { type: 'Gallery' as const }
            : { type: 'Ground' as const },
        };
        studentMap.set(regNo, student);
      }
    }

    const studentsArray: ImportedStudent[] = Array.from(studentMap.values());

    const diagnostics = {
      rows_read: rawData.length,
      rows_with_register_no: normalizedRows.filter((row) => String(row.register_no || '').trim()).length,
      skipped_missing_register: skippedMissingRegister,
      skipped_missing_name: skippedMissingName,
      rank_only_rows: rankOnlyRows,
    };

    if (studentsArray.length === 0) {
      return NextResponse.json(
        {
          error:
            rankOnlyRows > 0
              ? 'The uploaded sheet contains mostly rank-only rows. Student identity columns like REGISTER_NUMBER and STUDENT_NAME are empty for most rows.'
              : 'No valid student rows found in the uploaded sheet.',
          ...diagnostics,
          type: uploadType,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    // Seats are assigned fully by backend rules using upload order and award types,
    // so students already on the ground floor may move when more are added.
    let existingGround: Array<StudentSeatLike & { upload_order: number }> = [];
    if (uploadType !== 'gallery') {
      const others = await User.find({
        seating_category: 'ground',
        register_no: { $nin: studentsArray.map((s) => s.register_no) },
      })
        .select('register_no awards upload_order')
        .lean<Array<{ register_no: string; awards?: StudentSeatLike['awards']; upload_order?: number }>>();

      existingGround = others.map((u) => ({
        register_no: u.register_no,
        awards: u.awards || [],
        upload_order: u.upload_order ?? 0,
        // Start without a seat so that nobody keeps one that is handed to someone else.
        seat: { type: 'Ground' as const },
      }));

      assignGroundSeats(
        [...existingGround, ...studentsArray].sort((a, b) => a.upload_order - b.upload_order)
      );
    }

    const result = await User.bulkWrite([
      ...studentsArray.map((student) => ({
        updateOne: {
          filter: { register_no: student.register_no },
          update: {
            $set: student,
            // Only for new students: a re-upload must never break links that were
            // already emailed or erase RSVPs, check-ins and email history.
            $setOnInsert: {
              rsvp_status: null,
              qr_code: randomBytes(16).toString('hex'),
              checked_in: false,
              email_status: { sent: false, opened: false, clicked: false },
            },
          },
          upsert: true,
        },
      })),
      ...existingGround.map((student) => ({
        updateOne: {
          filter: { register_no: student.register_no },
          update: { $set: { seat: student.seat } },
        },
      })),
    ]);

    const withoutSeat =
      uploadType === 'gallery'
        ? 0
        : [...existingGround, ...studentsArray].filter((s) => !(s.seat && 'section' in s.seat && s.seat.section)).length;

    return NextResponse.json({
      success: true,
      total: studentsArray.length,
      inserted: result.upsertedCount,
      modified: studentsArray.length - result.upsertedCount,
      without_seat: withoutSeat,
      type: uploadType,
      ...diagnostics,
    });
  } catch (error) {
    return serverError('upload', error, 'Upload failed');
  }
}
