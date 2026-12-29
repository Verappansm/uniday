import { NextRequest, NextResponse } from 'next/server';
import type { PipelineStage } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { requireRole } from '@/lib/auth';
import { escapeRegex, serverError, unauthorized } from '@/lib/api';

function toInt(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

// List students with filters. limit=0 returns every match.
export async function GET(request: NextRequest) {
  try {
    const session = await requireRole(request, ['admin', 'volunteer', 'mc']);
    if (!session) return unauthorized();

    const { searchParams } = request.nextUrl;
    const filter: Record<string, unknown> = {};

    const awardType = searchParams.get('award_type');
    if (awardType) filter['awards.type'] = { $regex: escapeRegex(awardType), $options: 'i' };

    const rsvp = searchParams.get('rsvp');
    if (rsvp) filter.rsvp_status = rsvp;

    const checkedIn = searchParams.get('checked_in');
    if (checkedIn === 'true' || checkedIn === 'present') filter.checked_in = true;
    else if (checkedIn === 'false' || checkedIn === 'absent') filter.checked_in = false;

    const emailStatus = searchParams.get('email_status');
    if (emailStatus === 'sent') filter['email_status.sent'] = true;
    else if (emailStatus === 'pending') filter['email_status.sent'] = false;
    else if (emailStatus === 'opened') filter['email_status.opened'] = true;
    else if (emailStatus === 'clicked') filter['email_status.clicked'] = true;

    const category = searchParams.get('category');
    if (category) filter.seating_category = category;

    const search = searchParams.get('search')?.trim().slice(0, 100);
    if (search) {
      const match = { $regex: escapeRegex(search), $options: 'i' };
      filter.$or = [{ student_name: match }, { register_no: match }, { email: match }];
    }

    const page = Math.max(1, toInt(searchParams.get('page'), 1));
    const limit = toInt(searchParams.get('limit'), 50);
    const sort = searchParams.get('sort');

    const pipeline: PipelineStage[] = [{ $match: filter }];
    if (sort === 'seating') {
      // 'ground' students first, then by seat
      pipeline.push({
        $sort: { seating_category: -1, 'seat.section': 1, 'seat.row': 1, 'seat.column': 1, register_no: 1 },
      });
    } else if (sort === 'upload_order') {
      pipeline.push({ $sort: { upload_order: 1, register_no: 1 } });
    } else if (sort === 'email_sent') {
      pipeline.push({ $sort: { 'email_status.sent_at': -1, register_no: 1 } });
    } else {
      pipeline.push({ $sort: { register_no: 1 } });
    }
    if (limit > 0) pipeline.push({ $skip: (page - 1) * limit }, { $limit: limit });

    // qr_code is the check-in and RSVP credential, so it never leaves the server here.
    const hidden: Record<string, 0> = { qr_code: 0, phone: 0, seating_raw: 0, __v: 0 };
    if (session.role !== 'admin') Object.assign(hidden, { email: 0, email_status: 0, rsvp_reason: 0 });
    pipeline.push({ $project: hidden });

    await dbConnect();
    const [users, total] = await Promise.all([User.aggregate(pipeline), User.countDocuments(filter)]);

    return NextResponse.json({
      users,
      total,
      page,
      pages: limit === 0 ? 1 : Math.ceil(total / limit),
    });
  } catch (error) {
    return serverError('users', error, 'Failed to load students');
  }
}
