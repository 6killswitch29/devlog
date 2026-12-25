import { toForm } from './frontmatter';
import type { RepoFile } from './github';

/** 이미 쓴 태그(많이 쓴 순)와 시리즈 이름. 발행 창에서 골라 쓴다. */
export function suggestions(files: RepoFile[]): { knownTags: string[]; knownSeries: string[] } {
	const counts = new Map<string, number>();
	const series = new Set<string>();
	for (const file of files) {
		const form = toForm(file.name, file.text);
		for (const tag of form.tags.split(', ').filter(Boolean)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
		if (form.series) series.add(form.series);
	}
	const knownTags = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(([tag]) => tag);
	return { knownTags, knownSeries: [...series] };
}
