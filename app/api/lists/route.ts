import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession } from '@/lib/session';
import { prisma } from '@/lib/db';
import { ListSchema } from '@/lib/definitions';
import { ensureBuiltInLists } from '@/lib/collections';
import { getCollectionSummaries } from '@/lib/taskQueries';

export async function GET(request: NextRequest) {
  try {
    const session = await getRequestSession();

    if (!session?.userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    await ensureBuiltInLists(session.userId);
    if (request.nextUrl.searchParams.get('summary') === '1') {
      return NextResponse.json({ success: true, lists: await getCollectionSummaries(session.userId) });
    }
    const lists = await prisma.list.findMany({
      where: { userId: session.userId },
      include: {
        tasks: {
          orderBy: { createdAt: 'desc' },
        },
        anniversaries: {
          orderBy: { date: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ success: true, lists });
  } catch (error) {
    console.error('GET lists error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getRequestSession();

    if (!session?.userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = ListSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json({
        errors: validated.error.flatten().fieldErrors,
      }, { status: 400 });
    }

    const list = await prisma.list.create({
      data: {
        name: validated.data.name,
        userId: session.userId,
        type: 'regular',
      },
      include: {
        tasks: true,
        anniversaries: true,
      },
    });

    return NextResponse.json({ success: true, list });
  } catch (error) {
    console.error('POST list error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
