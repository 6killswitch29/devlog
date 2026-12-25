import { NextResponse } from 'next/server';
import { ADMIN } from '@/lib/admin/config';
import { validate } from '@/lib/admin/frontmatter';
import { commitPost, deleteFile, GitHubError } from '@/lib/admin/github';
import { IMAGE_NAME, isValidSlug } from '@/lib/admin/post-file';
import { readSession } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

const SHA = /^[0-9a-f]{40}$/;
const isSha = (value: unknown): value is string => typeof value === 'string' && SHA.test(value);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

function failFrom(error: unknown) {
	const status = error instanceof GitHubError ? error.status : 500;
	// 다른 곳(로컬 편집·다른 창)에서 먼저 고쳤을 때
	if (status === 409) return fail('이 글이 다른 곳에서 먼저 바뀌었습니다.', 409);
	// 저장하는 사이 저장소에 다른 커밋이 올라왔을 때
	if (status === 422) return fail('저장소가 방금 바뀌었습니다. 한 번 더 눌러 주세요.', 503);
	console.error(error);
	return fail('GitHub에 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 502);
}

/** 발행 = 글과 사진을 저장소에 커밋. 커밋되면 Vercel이 다시 빌드한다. */
export async function POST(request: Request) {
	const session = await readSession();
	if (!session) return fail('로그인이 필요합니다.', 401);

	const { slug, text, sha, images = [] } = (await request.json()) as {
		slug?: string;
		text?: string;
		/** 고치는 글의 현재 sha. 새 글이면 없다. */
		sha?: string;
		images?: { name: string; sha: string }[];
	};

	if (!slug || !isValidSlug(slug)) return fail('글 주소는 영문 소문자, 숫자, 하이픈만 쓸 수 있습니다.', 400);
	if (typeof text !== 'string' || !text.trim()) return fail('내용이 비어 있습니다.', 400);
	if (sha !== undefined && !isSha(sha)) return fail('잘못된 요청입니다.', 400);
	if (!Array.isArray(images) || !images.every((image) => IMAGE_NAME.test(image?.name) && isSha(image.sha))) {
		return fail('사진 정보가 잘못됐습니다.', 400);
	}

	const checked = validate(text);
	if (!checked.ok) return fail(`글 정보 오류: ${checked.message}`, 400);

	try {
		await commitPost(session.token, {
			path: `${ADMIN.postsDir}/${slug}.md`,
			text,
			sha,
			message: `${sha ? '글 수정' : '새 글'}: ${slug}`,
			images: images.map((image) => ({ path: `${ADMIN.imagesDir}/${image.name}`, sha: image.sha })),
		});
		return NextResponse.json({ ok: true });
	} catch (error) {
		return failFrom(error);
	}
}

export async function DELETE(request: Request) {
	const session = await readSession();
	if (!session) return fail('로그인이 필요합니다.', 401);

	const { slug, sha } = (await request.json()) as { slug?: string; sha?: string };
	if (!slug || !isValidSlug(slug) || !isSha(sha)) return fail('잘못된 요청입니다.', 400);

	try {
		await deleteFile(session.token, `${ADMIN.postsDir}/${slug}.md`, sha, `글 삭제: ${slug}`);
		return NextResponse.json({ ok: true });
	} catch (error) {
		return failFrom(error);
	}
}
