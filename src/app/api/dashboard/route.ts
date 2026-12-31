import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { requireRole } from '@/lib/auth';
import { serverError, unauthorized } from '@/lib/api';

const countIf = (field: string, value: unknown) => ({
  $sum: { $cond: [{ $eq: [field, value] }, 1, 0] },
});

export async function GET(request: NextRequest) {
  try {
    if (!(await requireRole(request, ['admin']))) return unauthorized();
    await dbConnect();

    // One pass over the collection instead of ten separate counts.
    const [[totals], awardStats] = await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            ground: countIf('$seating_category', 'ground'),
            gallery: countIf('$seating_category', 'gallery'),
            sent: countIf('$email_status.sent', true),
            opened: countIf('$email_status.opened', true),
            clicked: countIf('$email_status.clicked', true),
            yes: countIf('$rsvp_status', 'yes'),
            no: countIf('$rsvp_status', 'no'),
            checkedIn: countIf('$checked_in', true),
          },
        },
      ]),
      User.aggregate([
        { $unwind: '$awards' },
        { $group: { _id: '$awards.type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const t = totals ?? {
      total: 0, ground: 0, gallery: 0, sent: 0, opened: 0, clicked: 0, yes: 0, no: 0, checkedIn: 0,
    };

    return NextResponse.json({
      total: t.total,
      ground: t.ground,
      gallery: t.gallery,
      email: { sent: t.sent, opened: t.opened, clicked: t.clicked },
      rsvp: { yes: t.yes, no: t.no, pending: t.total - t.yes - t.no },
      attendance: { checkedIn: t.checkedIn, total: t.total },
      awardStats,
    });
  } catch (error) {
    return serverError('dashboard', error, 'Failed to load dashboard');
  }
}
