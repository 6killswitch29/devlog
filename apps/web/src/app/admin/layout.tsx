import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
	title: '관리',
	robots: { index: false, follow: false },
};

/** 관리 화면은 사이트 셸(사이드바) 없이 쓴다. 폭은 각 화면이 정한다. */
export default function AdminLayout({ children }: { children: ReactNode }) {
	return children;
}
