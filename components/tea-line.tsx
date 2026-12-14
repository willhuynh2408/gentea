import { ClipboardCheck, GitBranch, PackageCheck, QrCode, Scale, Sprout } from 'lucide-react';
import './tea-line.css';

const stations = [
  { Icon: Sprout, name: 'Nguồn gốc', text: 'Lô đến từ đâu' },
  { Icon: ClipboardCheck, name: 'Chất lượng', text: 'Đã kiểm tra ra sao' },
  { Icon: Scale, name: 'Đối chiếu', text: 'Hợp đơn hàng nào' },
  { Icon: PackageCheck, name: 'Cấp phát', text: 'Ai duyệt, lấy bao nhiêu' },
  { Icon: GitBranch, name: 'Phả hệ lô', text: 'Đi vào mẻ nào' },
  { Icon: QrCode, name: 'Hộ chiếu', text: 'Người uống xem được gì' },
];

const wave = 'M0 92C40 60 60 48 100 48C200 48 200 112 300 112S400 48 500 48S600 112 700 112S800 48 900 48S1000 112 1100 112C1140 112 1170 96 1200 80';

/** Một sợi chỉ đi qua sáu trạm. Chữ đứng yên để đọc; chỉ có đốm sáng đi chậm dọc sợi chỉ. */
export function TeaLine() {
  return <section className="tl" aria-label="Những gì GIỮ LÔ theo dõi trên mỗi lô trà">
    <svg className="tl-edge" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H1440V6C1080 92 360 92 0 6Z" /></svg>
    <div className="tl-track">
      <svg viewBox="0 0 1200 230" preserveAspectRatio="none" aria-hidden="true">
        <path className="tl-shadow" d={wave} transform="translate(0 12)" />
        <path className="tl-thread" d={wave} />
        <path className="tl-light" d={wave} pathLength={1} />
      </svg>
      <ol>{stations.map(({ Icon, name, text }, index) => <li key={name}>
        <i style={{ animationDelay: `${index * 6}s` }}><Icon size={22} strokeWidth={1.5} aria-hidden="true" /></i>
        <strong>{name}</strong><span>{text}</span>
      </li>)}</ol>
    </div>
  </section>;
}
