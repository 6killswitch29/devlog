'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { imagePaths, readImage, today } from '@/lib/admin/drafts';
import { isValidSlug, toFileText, type PostForm } from '@/lib/admin/post-file';
import { button, field, primary } from './styles';

const label = 'mb-1.5 block font-semibold';
const hint = 'mt-1.5 text-[0.875rem] leading-snug text-fg-muted';

const splitTags = (tags: string) => tags.split(',').map((tag) => tag.trim()).filter(Boolean);

/** 첫 문단을 설명으로 쓴다. 제목, 코드, 표, 사진은 건너뛴다. */
function firstParagraph(body: string): string {
	const text = body.split(/\n\s*\n/).find((part) => part.trim() && !/^\s*([#>|!`<-]|\d+\.)/.test(part)) ?? '';
	return text
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>|[*_`]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 120);
}

export default function PublishDialog({
	form,
	sha,
	wasPublic,
	knownTags,
	knownSeries,
	onChange,
	onClose,
	onPublished,
}: {
	form: PostForm;
	sha?: string;
	wasPublic: boolean;
	knownTags: string[];
	knownSeries: string[];
	onChange: (patch: Partial<PostForm>) => void;
	onClose: () => void;
	onPublished: (slug: string) => Promise<void>;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const isNew = !sha;
	// 초안을 고치다가 실수로 공개하지 않도록, 이미 있는 글은 지금 상태에서 시작한다.
	const [isPublic, setPublic] = useState(isNew || wasPublic);
	const [stampUpdate, setStampUpdate] = useState(false);
	const [typing, setTyping] = useState('');
	const [error, setError] = useState<{ message: string; login?: boolean } | null>(null);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		dialog.current?.showModal();
		const patch: Partial<PostForm> = {};
		if (!form.description) patch.description = firstParagraph(form.body);
		if (!form.pubDate) patch.pubDate = today();
		if (Object.keys(patch).length > 0) onChange(patch);
		// 창이 열릴 때 한 번만 빈칸을 채운다.
	}, []);

	const tags = splitTags(form.tags);
	const setTags = (next: string[]) => onChange({ tags: [...new Set(next)].join(', ') });
	/** 태그는 주소(/tags/<태그>/)가 되므로 주소를 깨는 글자는 뺀다. */
	const withTyped = () => {
		const tag = typing.trim().toLowerCase().replace(/[,/?#%\\]/g, '').replace(/\s+/g, '-');
		return tag ? [...new Set([...tags, tag])] : tags;
	};
	const addTyped = () => {
		setTags(withTyped());
		setTyping('');
	};

	// 새 글은 날짜 뒤의 이름만 받고, 이미 있는 글은 주소를 바꾸지 않는다(걸어 둔 링크가 깨진다).
	const slug = isNew ? `${form.pubDate}-${form.slug}` : form.slug;

	function refuse(id: string, message: string) {
		setError({ message });
		document.getElementById(id)?.focus();
	}

	async function submit(event: FormEvent) {
		event.preventDefault();
		const finalTags = withTyped();
		addTyped();
		if (!form.description.trim()) return refuse('description', '한 줄 설명을 써 주세요.');
		if (!isValidSlug(slug)) {
			return refuse('slug', form.slug ? '글 주소에서 한글, 대문자, 띄어쓰기를 빼 주세요.' : '글 주소를 써 주세요.');
		}
		if (finalTags.length === 0) return refuse('tag', '태그를 하나 이상 골라 주세요.');

		setError(null);
		setSaving(true);
		try {
			const images = [];
			for (const path of imagePaths(form.body)) {
				const blob = await readImage(path);
				if (!blob) continue; // 이미 올라간 사진
				const { sha } = await send('/api/admin/image/', { method: 'POST', body: blob });
				images.push({ name: path.split('/').pop(), sha });
			}
			const text = toFileText({
				...form,
				slug,
				tags: finalTags.join(', '),
				draft: !isPublic,
				updatedDate: stampUpdate ? today() : form.updatedDate,
			});
			await send('/api/admin/save/', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ slug, text, sha, images }),
			});
			await onPublished(slug);
		} catch (cause) {
			setSaving(false);
			setError(
				cause instanceof SendError
					? { message: cause.message, login: cause.status === 401 }
					: { message: '연결할 수 없습니다. 인터넷을 확인하고 다시 눌러 주세요.' },
			);
		}
	}

	return (
		<dialog
			ref={dialog}
			onClose={onClose}
			onCancel={(event) => saving && event.preventDefault()}
			aria-labelledby="publish-title"
			className="m-0 ml-auto h-dvh max-h-none w-[min(28rem,100vw)] max-w-none bg-bg text-fg backdrop:bg-black/45"
		>
			<form
				onSubmit={(event) => void submit(event)}
				// 칸에서 Enter를 눌렀다고 바로 발행되면 안 된다. 발행은 버튼으로만 한다.
				onKeyDown={(event) => event.key === 'Enter' && event.target instanceof HTMLInputElement && event.preventDefault()}
				noValidate
				className="flex min-h-full flex-col gap-6 px-7 pt-7"
			>
				<h2 id="publish-title">발행하기</h2>

				<div>
					<label className={label} htmlFor="description">
						한 줄 설명
					</label>
					<textarea
						id="description"
						rows={3}
						value={form.description}
						onChange={(event) => onChange({ description: event.target.value })}
						className={field}
					/>
					<p className={hint}>글 목록과 검색 결과에 나옵니다.</p>
				</div>

				<div>
					<label className={label} htmlFor="slug">
						글 주소
					</label>
					{isNew ? (
						<>
							<div className={`${field} flex items-center focus-within:border-accent`}>
								<span className="shrink-0 text-fg-muted">/blog/{form.pubDate}-</span>
								<input
									id="slug"
									value={form.slug}
									onChange={(event) => onChange({ slug: event.target.value.trim() })}
									placeholder="my-first-post"
									autoCapitalize="off"
									spellCheck={false}
									className="min-w-0 flex-1 outline-none placeholder:text-fg-muted"
								/>
							</div>
							<p className={hint}>영문 소문자, 숫자, 하이픈만 쓸 수 있습니다. 발행한 뒤에는 바꿀 수 없습니다.</p>
						</>
					) : (
						<p id="slug" className="text-[0.9375rem] text-fg-muted">
							/blog/{form.slug}/
						</p>
					)}
				</div>

				<div>
					<label className={label} htmlFor="tag">
						태그
					</label>
					<input
						id="tag"
						list="known-tags"
						value={typing}
						onChange={(event) => setTyping(event.target.value)}
						onKeyDown={(event) => {
							if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
							event.preventDefault();
							addTyped();
						}}
						placeholder="입력하고 Enter"
						className={field}
					/>
					<datalist id="known-tags">
						{knownTags.map((tag) => (
							<option key={tag} value={tag} />
						))}
					</datalist>
					<div className="mt-2 flex flex-wrap gap-1.5">
						{[...new Set([...tags, ...knownTags.slice(0, 8)])].map((tag) => {
							const on = tags.includes(tag);
							return (
								<button
									key={tag}
									type="button"
									aria-pressed={on}
									onClick={() => setTags(on ? tags.filter((other) => other !== tag) : [...tags, tag])}
									className={`cursor-pointer rounded-[var(--radius)] border px-2.5 py-1 text-[0.875rem] ${on ? 'border-accent font-semibold text-accent' : 'border-border'}`}
								>
									{tag}
								</button>
							);
						})}
					</div>
				</div>

				<details open={Boolean(form.series)}>
					<summary className="w-fit cursor-pointer font-semibold">시리즈와 날짜</summary>
					<div className="mt-3 grid grid-cols-[1fr_6rem] gap-3 text-[0.9375rem]">
						<label>
							시리즈 이름
							<input
								list="known-series"
								value={form.series}
								onChange={(event) => onChange({ series: event.target.value })}
								className={field}
							/>
							<datalist id="known-series">
								{knownSeries.map((name) => (
									<option key={name} value={name} />
								))}
							</datalist>
						</label>
						<label>
							순서
							<input
								type="number"
								min={1}
								value={form.seriesOrder}
								onChange={(event) => onChange({ seriesOrder: event.target.value })}
								className={field}
							/>
						</label>
						<label className="col-span-2">
							발행일
							<input
								type="date"
								required
								value={form.pubDate}
								onChange={(event) => event.target.value && onChange({ pubDate: event.target.value })}
								className={field}
							/>
						</label>
					</div>
				</details>

				{wasPublic && (
					<label className="flex items-center gap-2">
						<input type="checkbox" checked={stampUpdate} onChange={(event) => setStampUpdate(event.target.checked)} />
						오늘 수정했다고 표시
					</label>
				)}

				<div className="sticky bottom-0 mt-auto border-t border-border bg-bg py-4">
					<p role="alert" className="mb-3 empty:hidden text-[0.9375rem] leading-snug text-accent">
						{error?.message}
						{error?.login && (
							<a href="/admin/" target="_blank" className="ml-1 font-semibold underline">
								새 창에서 로그인하고 다시 누르세요
							</a>
						)}
					</p>
					<div className="mb-4 flex flex-col gap-1.5">
						<label className="flex items-center gap-2">
							<input type="checkbox" checked={isPublic} onChange={(event) => setPublic(event.target.checked)} />
							사이트에 공개
						</label>
						{!isPublic && (
							<p className="text-[0.875rem] leading-snug text-fg-muted">
								사이트에는 나오지 않지만, 저장소가 공개라서 GitHub에서는 누구나 볼 수 있습니다.
							</p>
						)}
					</div>
					<div className="flex justify-end gap-2">
						<button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={button}>
							더 쓰기
						</button>
						<button type="submit" disabled={saving} className={primary}>
							{saving ? '올리는 중' : isPublic ? '발행' : '초안으로 저장'}
						</button>
					</div>
				</div>
			</form>
		</dialog>
	);
}

class SendError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

async function send(url: string, init: RequestInit): Promise<{ sha: string }> {
	const res = await fetch(url, init);
	const data = (await res.json().catch(() => ({}))) as { sha: string; error?: string };
	if (!res.ok) throw new SendError(res.status, data.error ?? '저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
	return data;
}
