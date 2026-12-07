import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession } from '@/lib/session';
import { prisma } from '@/lib/db';
import { TaskSchema } from '@/lib/definitions';
import { getTaskPage, parseTaskQuery } from '@/lib/taskQueries';

export async function GET(request: NextRequest) {
  try {
    const session = await getRequestSession();
    if (!session?.userId) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    const query = parseTaskQuery(request.nextUrl.searchParams);
    if (!query) return NextResponse.json({ message: 'Invalid task filters or cursor' }, { status: 400 });

    const list = await prisma.list.findFirst({
      where: { id: query.listId, userId: session.userId, type: { notIn: ['anniversary', 'routine'] } },
      select: { id: true },
    });
    if (!list) return NextResponse.json({ message: 'Collection not found' }, { status: 404 });

    return NextResponse.json(await getTaskPage(session.userId, query));
  } catch (error) {
    console.error('GET tasks error:', error);
    return NextResponse.json({ message: 'Could not load tasks' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getRequestSession();

    if (!session?.userId) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = TaskSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json({
        errors: validated.error.flatten().fieldErrors,
      }, { status: 400 });
    }

    const { name, description, dueDate, priority, status, listId } = validated.data;

    // Verify ownership of the list
    const list = await prisma.list.findUnique({
      where: { id: listId },
    });

    if (!list) {
      return NextResponse.json({ message: 'Target list not found' }, { status: 404 });
    }

    if (list.userId !== session.userId) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    if (list.type === 'anniversary' || list.type === 'routine') {
      return NextResponse.json({ message: 'Tasks can only be added to regular collections' }, { status: 400 });
    }

    const task = await prisma.task.create({
      data: {
        name,
        description,
        dueDate,
        priority,
        status,
        listId,
        userId: session.userId,
      },
    });

    return NextResponse.json({ success: true, task });
  } catch (error) {
    console.error('POST task error:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
