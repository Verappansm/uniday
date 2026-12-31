import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User, { type IUser } from '@/models/User';
import { badRequest, isToken, readJsonObject, serverError } from '@/lib/api';

const MAX_REASON_LENGTH = 500;

// Only what the RSVP page renders. Email, phone and tracking data stay on the server.
function publicStudent(user: IUser) {
  return {
    student_name: user.student_name,
    register_no: user.register_no,
    school: user.school,
    program: user.program,
    branch: user.branch,
    batch: user.batch,
    awards: user.awards,
    rsvp_status: user.rsvp_status,
    rsvp_reason: user.rsvp_reason,
    seat: user.seat,
    seating_category: user.seating_category,
    qr_code: user.qr_code,
  };
}

const invalidLink = () => NextResponse.json({ error: 'Invalid token' }, { status: 404 });

// Load a student for the RSVP page
export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get('token');
    if (!isToken(token)) return invalidLink();

    await dbConnect();
    const user = await User.findOne({ qr_code: token }).lean<IUser>();
    if (!user) return invalidLink();

    if (!user.email_status?.clicked) {
      await User.updateOne(
        { qr_code: token, 'email_status.clicked': { $ne: true } },
        { $set: { 'email_status.clicked': true, 'email_status.clicked_at': new Date() } }
      );
    }

    return NextResponse.json({ student: publicStudent(user) });
  } catch (error) {
    return serverError('rsvp:get', error, 'Failed to load RSVP');
  }
}

// Submit an RSVP
export async function POST(request: NextRequest) {
  try {
    const body = await readJsonObject(request);
    const token = body?.token;
    const status = body?.rsvp_status;
    const reason = typeof body?.rsvp_reason === 'string' ? body.rsvp_reason.trim() : '';

    if (!isToken(token)) return invalidLink();
    if (status !== 'yes' && status !== 'no') return badRequest('RSVP must be yes or no');
    if (reason.length > MAX_REASON_LENGTH) {
      return badRequest(`Reason must be at most ${MAX_REASON_LENGTH} characters`);
    }

    await dbConnect();
    const user = await User.findOneAndUpdate(
      { qr_code: token },
      status === 'no' && reason
        ? { $set: { rsvp_status: status, rsvp_reason: reason } }
        : { $set: { rsvp_status: status }, $unset: { rsvp_reason: 1 } },
      { returnDocument: 'after' }
    ).lean<IUser>();
    if (!user) return invalidLink();

    return NextResponse.json({ success: true, student: publicStudent(user) });
  } catch (error) {
    return serverError('rsvp:post', error, 'RSVP failed');
  }
}
