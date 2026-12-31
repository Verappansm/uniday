import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { COLS, ROWS, SECTIONS } from '@/lib/seating';
import { requireRole } from '@/lib/auth';
import { badRequest, readJsonObject, serverError, unauthorized } from '@/lib/api';

// Seated students, filterable by category, section and attendance
export async function GET(request: NextRequest) {
  try {
    const session = await requireRole(request, ['admin', 'volunteer', 'mc']);
    if (!session) return unauthorized();

    const { searchParams } = request.nextUrl;
    const checkedIn = searchParams.get('checked_in');
    const section = searchParams.get('section');

    const query: Record<string, unknown> = {
      seating_category: searchParams.get('category') || 'ground',
    };
    if (checkedIn === 'true') query.checked_in = true;
    else if (checkedIn === 'false') query.checked_in = false;
    if (section) query['seat.section'] = section;

    await dbConnect();
    const students = await User.find(query)
      .select('register_no student_name school branch awards seat checked_in rsvp_status seating_category upload_order')
      .sort({ 'seat.section': 1, 'seat.row': 1, 'seat.column': 1 })
      .lean();

    return NextResponse.json({ students, total: students.length, viewer_role: session.role });
  } catch (error) {
    return serverError('seating:get', error, 'Failed to load seating');
  }
}

// Move a student to a specific ground-floor seat
export async function PUT(request: NextRequest) {
  try {
    if (!(await requireRole(request, ['admin']))) return unauthorized();

    const body = await readJsonObject(request);
    const registerNo = body?.register_no;
    const seat = body?.seat as Record<string, unknown> | undefined;
    const section = SECTIONS.find((s) => s === seat?.section);
    const row = ROWS.find((r) => r === seat?.row);
    const column = COLS.find((c) => c === Number(seat?.column));

    if (typeof registerNo !== 'string' || !registerNo) return badRequest('Register number is required');
    if (!section || !row || !column) return badRequest('Seat must have a valid section, row and column');

    await dbConnect();
    const taken = await User.exists({
      register_no: { $ne: registerNo },
      'seat.section': section,
      'seat.row': row,
      'seat.column': column,
    });
    if (taken) return NextResponse.json({ error: 'Seat is already assigned' }, { status: 409 });

    const student = await User.findOneAndUpdate(
      { register_no: registerNo },
      { $set: { seat: { section, row, column, type: 'Ground' } } },
      { returnDocument: 'after' }
    )
      .select('register_no student_name seat')
      .lean();
    if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });

    return NextResponse.json({ success: true, student });
  } catch (error) {
    return serverError('seating:put', error, 'Failed to update seat');
  }
}
