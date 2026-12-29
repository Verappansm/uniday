import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User, { type IUser } from '@/models/User';
import { requireRole } from '@/lib/auth';
import { badRequest, isToken, readJsonObject, serverError, unauthorized } from '@/lib/api';
import { buildSectionGrid } from '@/lib/seating';

async function describe(user: IUser) {
  const section = user.seat?.section;
  const sectionStudents = section
    ? await User.find({ seating_category: user.seating_category, 'seat.section': section })
        .select('register_no student_name school branch awards seat checked_in rsvp_status')
        .lean<IUser[]>()
    : [];

  return {
    student: {
      student_name: user.student_name,
      register_no: user.register_no,
      school: user.school,
      branch: user.branch,
      program: user.program,
      seat: user.seat,
      seating_category: user.seating_category,
      awards: user.awards,
    },
    seat_map: section ? buildSectionGrid(sectionStudents, String(section)) : null,
  };
}

// Check in by QR token or register number
export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(request, ['admin', 'volunteer']);
    if (!session) return unauthorized();

    const body = await readJsonObject(request);
    const token = body?.token;
    const registerNo = body?.register_no;

    let lookup: { qr_code: string } | { register_no: string };
    if (token) {
      if (!isToken(token)) return badRequest('This is not a valid UniDay QR code');
      lookup = { qr_code: token };
    } else if (typeof registerNo === 'string' && registerNo.trim()) {
      lookup = { register_no: registerNo.trim() };
    } else {
      return badRequest('Token or register number is required');
    }

    await dbConnect();
    const user = await User.findOneAndUpdate(
      { ...lookup, checked_in: false },
      { $set: { checked_in: true } },
      { returnDocument: 'after' }
    ).lean<IUser>();

    if (user) {
      return NextResponse.json({
        success: true,
        checked_in_by: session.username,
        ...(await describe(user)),
      });
    }

    const existing = await User.findOne(lookup).lean<IUser>();
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Already checked in', already_checked_in: true, ...(await describe(existing)) },
      { status: 409 }
    );
  } catch (error) {
    return serverError('checkin', error, 'Check-in failed');
  }
}
