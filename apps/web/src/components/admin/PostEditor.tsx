'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { previewAction } from '@/app/admin/actions';
import { addImage, imagePaths, readDraft, readImage, removeDraft, writeDraft, type Draft } from '@/lib/admin/drafts';
import type { PostForm } from '@/lib/admin/post-file';
import PublishDialog from './PublishDialog';
import { button, primary } from './styles';

const EMPTY: PostForm = {
	slug: '',
	title: '',
	description: '',
	pubDate: '',
	updatedDate: '',
	tags: '',
	draft: false,
	series: '',
	seriesOrder: '',
	body: '',
};

const FENCE = '```';
const LINE_MARK = /^(#{2,3} |- |> )/;

/**
 * 글쓰기 화면. 왼쪽에 마크다운을 쓰면 오른쪽에 글 페이지와 같은 렌더러의 결과가 나온다.
 * 쓰는 동안은 이 브라우저에만 저장하고(lib/admin/drafts.ts), 발행할 때만 저장소에 커밋한다.
 */
export default function PostEditor({
	post,
	knownTags,
	knownSeries,
}: {
	/** 이미 저장소에 있는 글. 새 글이면 없다. */
	post?: { form: PostForm; sha: string };
	knownTags: string[];
	knownSeries: string[];
}) {
	const [form, setForm] = useState<PostForm>(post?.form ?? EMPTY);
	const [sha, setSha] = useState(post?.sha);
	const [ready, setReady] = useState(false);
	const [notice, setNotice] = useState('');
	const [tab, setTab] = useState<'write' | 'preview'>('write');
	const [dropping, setDropping] = useState(false);
	const [publishing, setPublishing] = useState(false);
	const [preview, setPreview] = useState<ReactNode>(<p className="text-fg-muted">미리보기를 만드는 중</p>);

	const id = useRef(post?.form.slug ?? '');
	/** 아직 저장하지 않은 내용. 화면을 닫을 때도 최신 값을 읽어야 해서 ref로 둔다. */
	const pending = useRef<Draft | null>(null);
	const bodyRef = useRef<HTMLTextAreaElement>(null);
	const editPane = useRef<HTMLElement>(null);
	const viewPane = useRef<HTMLElement>(null);
	const fileInput = useRef<HTMLInputElement>(null);

	// 쓰던 글 불러오기. 서버는 브라우저 저장소를 모르므로 화면이 뜬 뒤에 읽는다.
	useEffect(() => {
		id.current ||= new URLSearchParams(location.search).get('draft') ?? crypto.randomUUID();
		const draft = readDraft(id.current);
		if (draft) {
			setForm(draft.form);
			setSha(draft.sha);
			setNotice('이 브라우저에 저장된 글을 이어 씁니다');
		}
		setReady(true);
	}, []);

	const flush = useCallback(() => {
		const draft = pending.current;
		if (!draft) return true;
		try {
			writeDraft(draft);
		} catch {
			setNotice('저장 공간이 부족해 저장하지 못했습니다. 글을 따로 복사해 두세요');
			return false;
		}
		pending.current = null;
		// 새로고침해도 같은 글이 열리게 한다.
		if (!post) history.replaceState(null, '', `/admin/new/?draft=${draft.id}`);
		setNotice('이 브라우저에 저장됨');
		return true;
	}, [post]);

	const change = (patch: Partial<PostForm>) => {
		const next = { ...form, ...patch };
		setForm(next);
		pending.current = { id: id.current, form: next, sha, savedAt: Date.now() };
	};

	useEffect(() => {
		if (!pending.current) return;
		const timer = setTimeout(flush, 500);
		return () => clearTimeout(timer);
	}, [form, flush]);

	useEffect(() => {
		const onHide = () => void flush();
		window.addEventListener('pagehide', onHide);
		document.addEventListener('visibilitychange', onHide);
		return () => {
			window.removeEventListener('pagehide', onHide);
			document.removeEventListener('visibilitychange', onHide);
		};
	}, [flush]);

	// 미리보기. 입력이 멈추면 다시 그리고, 늦게 도착한 옛 결과는 버린다.
	useEffect(() => {
		if (!ready) return;
		let stale = false;
		const timer = setTimeout(async () => {
			const result = await previewAction(form.body).catch(() => ({ node: undefined, error: '연결할 수 없습니다.' }));
			if (stale) return;
			setPreview(result.error ? <p className="text-accent">미리보기를 만들지 못했습니다. {result.error}</p> : result.node);
		}, 300);
		return () => {
			stale = true;
			clearTimeout(timer);
		};
	}, [form.body, ready]);

	// 아직 올리지 않은 사진은 사이트에 없으므로 브라우저에 있는 파일로 바꿔 보여준다.
	useEffect(() => {
		const urls: string[] = [];
		let stale = false;
		for (const img of viewPane.current?.querySelectorAll('img') ?? []) {
			const path = imagePaths(img.getAttribute('src') ?? '')[0];
			if (!path) continue;
			void readImage(path).then((blob) => {
				if (!blob || stale) return;
				const url = URL.createObjectURL(blob);
				urls.push(url);
				img.src = url;
			});
		}
		return () => {
			stale = true;
			urls.forEach((url) => URL.revokeObjectURL(url));
		};
	}, [preview]);

	/* ---------- 서식 ---------- */

	/** execCommand로 넣어야 되돌리기(⌘Z)가 그대로 동작한다. 대체 API가 아직 없다. */
	function insert(text: string, from = bodyRef.current!.selectionStart, to = bodyRef.current!.selectionEnd) {
		const el = bodyRef.current!;
		el.focus();
		// 커서를 한 번 옮겨야 직전에 친 글자와 따로 되돌려진다.
		el.setSelectionRange(0, 0);
		el.setSelectionRange(from, to);
		document.execCommand('insertText', false, text);
	}

	function wrap(mark: string) {
		const el = bodyRef.current!;
		const start = el.selectionStart;
		const text = el.value.slice(start, el.selectionEnd) || '글자';
		insert(mark + text + mark);
		el.setSelectionRange(start + mark.length, start + mark.length + text.length);
	}

	function toggleLines(mark: string) {
		const el = bodyRef.current!;
		const from = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1;
		const end = el.value.indexOf('\n', el.selectionEnd);
		const to = end < 0 ? el.value.length : end;
		const lines = el.value.slice(from, to).split('\n');
		const on = lines.every((line) => line.startsWith(mark));
		insert(lines.map((line) => (on ? '' : mark) + line.replace(LINE_MARK, '')).join('\n'), from, to);
	}

	/** 앞뒤에 빈 줄을 두고 넣은 뒤, select에 해당하는 글자를 골라 둔다. */
	function insertBlock(text: string, select: string) {
		const el = bodyRef.current!;
		const before = el.value.slice(0, el.selectionStart);
		const gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
		insert(`${gap}${text}\n`);
		const at = before.length + gap.length + text.indexOf(select);
		el.setSelectionRange(at, at + select.length);
	}

	function insertLink() {
		const el = bodyRef.current!;
		const start = el.selectionStart;
		const text = el.value.slice(start, el.selectionEnd) || '링크 글자';
		insert(`[${text}](https://)`);
		el.setSelectionRange(start + text.length + 3, start + text.length + 11);
	}

	async function insertImages(files: Iterable<File>) {
		for (const file of files) {
			try {
				insertBlock(`![사진 설명](${await addImage(file)})`, '사진 설명');
			} catch (error) {
				setNotice(error instanceof Error ? error.message : '사진을 넣지 못했습니다.');
			}
		}
	}

	const tools: ([string, () => void] | null)[] = [
		['제목', () => toggleLines('## ')],
		['작은 제목', () => toggleLines('### ')],
		null,
		['굵게', () => wrap('**')],
		['기울임', () => wrap('_')],
		['링크', insertLink],
		null,
		['목록', () => toggleLines('- ')],
		['인용', () => toggleLines('> ')],
		['코드', () => insertBlock(`${FENCE}ts title="파일명.ts"\n\n${FENCE}`, '파일명.ts')],
		['표', () => insertBlock('| 항목 | 내용 |\n| --- | --- |\n|  |  |', '항목')],
		null,
		['사진', () => fileInput.current?.click()],
	];

	/** 한글 입력 중에는 key가 자모로 오므로 code로 비교한다. */
	function onKeyDown(event: KeyboardEvent) {
		if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
		if (event.code === 'KeyS') {
			event.preventDefault();
			flush();
			return;
		}
		if (event.target !== bodyRef.current) return;
		const action = { KeyB: () => wrap('**'), KeyI: () => wrap('_'), KeyK: insertLink }[event.code];
		if (!action) return;
		event.preventDefault();
		event.stopPropagation(); // ⌘K는 사이트 검색 단축키이기도 하다.
		action();
	}

	function openPublish() {
		if (!form.title.trim() || !form.body.trim()) {
			setNotice(form.title.trim() ? '내용을 먼저 써 주세요' : '제목을 먼저 써 주세요');
			return;
		}
		flush();
		setPublishing(true);
	}

	async function reload() {
		pending.current = null;
		await removeDraft({ id: id.current, form });
		location.reload();
	}

	const outdated = post && sha !== post.sha;

	return (
		<main className="flex h-dvh flex-col" onKeyDown={onKeyDown}>
			<header className="flex items-center gap-3 border-b border-border px-3 py-2 sm:px-5">
				<a href="/admin/" className={button}>
					글 목록
				</a>
				<p role="status" className="ml-auto text-right text-[0.875rem] leading-snug text-fg-muted">
					{notice}
				</p>
				<button type="button" onClick={openPublish} disabled={!ready} className={primary}>
					발행
				</button>
			</header>

			{outdated && (
				<div className="flex flex-wrap items-center gap-3 border-b border-border bg-bg-subtle px-5 py-2 text-[0.875rem]">
					<p>쓰는 동안 다른 곳에서 이 글이 바뀌었습니다. 이대로는 발행할 수 없습니다.</p>
					<button type="button" onClick={() => void reload()} className="cursor-pointer font-semibold text-accent">
						쓰던 내용을 버리고 최신 글 열기
					</button>
				</div>
			)}

			<div className="flex border-b border-border md:hidden">
				{(['write', 'preview'] as const).map((key) => (
					<button
						key={key}
						type="button"
						aria-pressed={tab === key}
						onClick={() => setTab(key)}
						className={`h-11 flex-1 border-b-2 ${tab === key ? 'border-accent font-semibold' : 'border-transparent text-fg-muted'}`}
					>
						{key === 'write' ? '쓰기' : '미리보기'}
					</button>
				))}
			</div>

			<div
				role="toolbar"
				aria-label="서식"
				// 버튼을 눌러도 본문의 커서와 선택 영역을 잃지 않게 한다.
				onMouseDown={(event) => event.preventDefault()}
				className={`shrink-0 gap-0.5 overflow-x-auto border-b border-border px-2 py-1.5 sm:px-4 md:flex ${tab === 'write' ? 'flex' : 'hidden'}`}
			>
				{tools.map((tool, index) =>
					tool ? (
						<button
							key={tool[0]}
							type="button"
							disabled={!ready}
							onClick={tool[1]}
							className="h-9 shrink-0 cursor-pointer rounded-[var(--radius)] px-2.5 text-[0.9375rem] hover:bg-bg-subtle"
						>
							{tool[0]}
						</button>
					) : (
						<span key={index} aria-hidden className="mx-1.5 my-2 w-px shrink-0 bg-border" />
					),
				)}
				<input
					ref={fileInput}
					type="file"
					accept="image/png,image/jpeg,image/webp,image/gif"
					multiple
					hidden
					onChange={(event: ChangeEvent<HTMLInputElement>) => {
						void insertImages([...(event.target.files ?? [])]);
						event.target.value = '';
					}}
				/>
			</div>

			<div className="grid min-h-0 flex-1 md:grid-cols-2">
				<section
					ref={editPane}
					aria-label="쓰기"
					onScroll={() => {
						const from = editPane.current!;
						const to = viewPane.current!;
						const ratio = from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight);
						to.scrollTop = ratio * (to.scrollHeight - to.clientHeight);
					}}
					onDragOver={(event) => {
						if (!event.dataTransfer.types.includes('Files')) return;
						event.preventDefault();
						setDropping(true);
					}}
					onDragLeave={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
					}}
					onDrop={(event) => {
						if (!event.dataTransfer.types.includes('Files')) return;
						event.preventDefault();
						setDropping(false);
						if (ready) void insertImages([...event.dataTransfer.files]);
					}}
					className={`min-h-0 min-w-0 flex-col overflow-y-auto border-border md:flex md:border-r ${tab === 'write' ? 'flex' : 'hidden'} ${
						dropping ? 'bg-bg-subtle outline-2 -outline-offset-2 outline-accent' : ''
					}`}
				>
					<textarea
						value={form.title}
						readOnly={!ready}
						onChange={(event) => change({ title: event.target.value.replace(/\n/g, ' ') })}
						onKeyDown={(event) => {
							if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
							event.preventDefault();
							bodyRef.current?.focus();
						}}
						rows={1}
						aria-label="제목"
						placeholder="제목"
						className="field-sizing-content w-full shrink-0 resize-none px-4 pt-5 pb-2 text-[1.75rem] leading-[1.35] font-bold tracking-[-0.01em] outline-none placeholder:text-fg-muted sm:px-8 sm:pt-8"
					/>
					<textarea
						ref={bodyRef}
						value={form.body}
						readOnly={!ready}
						onChange={(event) => change({ body: event.target.value })}
						onPaste={(event) => {
							// 표나 문서를 복사하면 글자와 그림이 함께 온다. 그때는 글자를 붙인다.
							const { files, types } = event.clipboardData;
							if (files.length === 0 || types.includes('text/plain')) return;
							event.preventDefault();
							void insertImages([...files]);
						}}
						spellCheck={false}
						aria-label="본문"
						placeholder="내용을 쓰세요. 사진은 붙여 넣거나 끌어다 놓으면 됩니다."
						className="field-sizing-content min-h-48 w-full flex-[1_0_auto] resize-none px-4 pt-2 pb-12 text-[1rem] leading-[1.8] outline-none placeholder:text-fg-muted sm:px-8"
					/>
				</section>

				<section
					ref={viewPane}
					aria-label="미리보기"
					className={`min-h-0 min-w-0 overflow-y-auto px-4 pt-5 pb-16 sm:px-8 sm:pt-8 md:block ${tab === 'preview' ? '' : 'hidden'}`}
				>
					<article className="mx-auto max-w-measure">
						<h1 className={`mb-8 leading-[1.35] ${form.title ? '' : 'text-fg-muted'}`}>{form.title || '제목'}</h1>
						<div className="prose">{preview}</div>
					</article>
				</section>
			</div>

			{publishing && (
				<PublishDialog
					form={form}
					sha={sha}
					wasPublic={post ? !post.form.draft : false}
					knownTags={knownTags}
					knownSeries={knownSeries}
					onChange={change}
					onClose={() => setPublishing(false)}
					onPublished={async (slug) => {
						pending.current = null;
						await removeDraft({ id: id.current, form });
						location.href = `/admin/?saved=${slug}`;
					}}
				/>
			)}
		</main>
	);
}
