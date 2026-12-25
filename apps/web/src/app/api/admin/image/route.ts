import { NextResponse } from 'next/server';
import { createBlob } from '@/lib/admin/github';
import { IMAGE_MAX_BYTES, IMAGE_TYPES } from '@/lib/admin/post-file';
import { readSession } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

/** 사진 한 장을 올리고 sha를 돌려준다. 발행할 때 이 sha로 글과 함께 커밋한다. */
export async function POST(request: Request) {
	const session = await readSession();
	if (!session) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

	const bytes = new Uint8Array(await request.arrayBuffer());
	const type = request.headers.get('Content-Type') ?? '';
	if (!(type in IMAGE_TYPES) || bytes.length === 0 || bytes.length > IMAGE_MAX_BYTES) {
		return NextResponse.json({ error: '올릴 수 없는 사진입니다.' }, { status: 400 });
	}

	try {
		return NextResponse.json({ sha: await createBlob(session.token, bytes) });
	} catch (error) {
		console.error(error);
		return NextResponse.json({ error: '사진을 올리지 못했습니다.' }, { status: 502 });
	}
}
