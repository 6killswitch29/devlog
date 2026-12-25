import { IMAGE_MAX_BYTES, IMAGE_TYPES, type PostForm } from './post-file';

/**
 * 쓰던 글은 이 브라우저에만 둔다. 저장소가 공개라서 초안을 커밋하면 누구나 볼 수 있다.
 * 글은 localStorage, 사진은 용량이 커서 Cache Storage에 넣는다.
 * ponytail: 기기 사이 동기화 없음. 필요해지면 비공개 저장소에 저장한다.
 */
export interface Draft {
	/** 새 글은 임의의 id, 이미 있는 글은 slug */
	id: string;
	form: PostForm;
	/** 고치기 시작한 시점의 파일 sha. 새 글이면 없다. */
	sha?: string;
	savedAt: number;
}

const PREFIX = 'devlog:draft:';
const IMAGES = 'devlog-draft-images';

export function readDraft(id: string): Draft | null {
	try {
		return JSON.parse(localStorage.getItem(PREFIX + id) ?? 'null') as Draft | null;
	} catch {
		return null;
	}
}

/** 용량이 넘치면 던진다. 부르는 쪽이 저장하지 못했다고 알려야 한다. */
export function writeDraft(draft: Draft): void {
	localStorage.setItem(PREFIX + draft.id, JSON.stringify(draft));
}

export function listDrafts(): Draft[] {
	return Object.keys(localStorage)
		.filter((key) => key.startsWith(PREFIX))
		.map((key) => readDraft(key.slice(PREFIX.length)))
		.filter((draft) => draft !== null)
		.sort((a, b) => b.savedAt - a.savedAt);
}

/** 쓰던 글과 그 글에만 있던 사진을 지운다. */
export async function removeDraft(draft: Pick<Draft, 'id' | 'form'>): Promise<void> {
	localStorage.removeItem(PREFIX + draft.id);
	const cache = await caches.open(IMAGES);
	await Promise.all(imagePaths(draft.form.body).map((path) => cache.delete(path)));
}

export function imagePaths(body: string): string[] {
	return [...new Set(body.match(/\/images\/\d{8}-[a-z0-9]{8}\.\w+/g))];
}

export async function readImage(path: string): Promise<Blob | undefined> {
	return (await (await caches.open(IMAGES)).match(path))?.blob();
}

/**
 * 사진을 브라우저에 넣고 본문에 쓸 경로를 돌려준다.
 * 다시 그려서 저장하므로 크기가 줄고, 촬영 위치 같은 숨은 정보도 사라진다.
 */
export async function addImage(file: File): Promise<string> {
	if (!(file.type in IMAGE_TYPES)) throw new Error('PNG, JPG, WebP, GIF 사진만 넣을 수 있습니다.');
	// GIF는 다시 그리면 움직임이 사라지므로 그대로 둔다.
	const blob = file.type === 'image/gif' ? file : await redraw(file);
	if (blob.size > IMAGE_MAX_BYTES) throw new Error('사진이 너무 큽니다. 4MB보다 작은 사진을 넣어 주세요.');

	const date = today().replaceAll('-', '');
	const path = `/images/${date}-${crypto.randomUUID().slice(0, 8)}.${IMAGE_TYPES[blob.type]}`;
	await (await caches.open(IMAGES)).put(path, new Response(blob, { headers: { 'Content-Type': blob.type } }));
	return path;
}

/** 본문 폭(42rem)의 두 배를 조금 넘는 크기면 충분하다. */
const MAX_WIDTH = 1600;

async function redraw(file: File): Promise<Blob> {
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error('사진 파일을 읽지 못했습니다.');
	});
	const scale = Math.min(1, MAX_WIDTH / bitmap.width);
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
	let blob = await encode('image/webp');
	// WebP로 저장하지 못하는 브라우저(Safari)는 PNG를 준다. 사진을 PNG로 두면 너무 커서 JPG로 바꾼다.
	if (blob?.type !== 'image/webp' && file.type === 'image/jpeg') blob = await encode('image/jpeg');
	if (!blob) throw new Error('사진을 처리하지 못했습니다.');
	return blob;
}

/** 이 기기 시간대의 오늘. toISOString()은 UTC라 한국에서는 오전 9시까지 어제가 된다. */
export function today(): string {
	return new Date().toLocaleDateString('sv');
}
