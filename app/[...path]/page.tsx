import {Suspense} from 'react';
import {Application} from '../../components/application';
export default function Page(){return <Suspense fallback={<div className="initial-loading">GIỮ LÔ · Đang tải…</div>}><Application/></Suspense>}
