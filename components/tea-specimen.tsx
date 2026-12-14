import './tea-specimen.css';

/* Bản vẽ "một tôm hai lá" và bốn ghi chú bám theo đường đi của lô trà: từ cuống lên búp. */
const notes = [
  { name: 'Lô trà', text: 'Hồ sơ nguồn gốc', dot: [301, 540], line: 'M301 540H190' },
  { name: 'Kiểm tra & đối chiếu', text: 'Chất lượng và tiêu chí đơn hàng', dot: [122, 270], line: 'M122 270V168' },
  { name: 'Sản xuất', text: 'Lô thực dùng và lô thành phẩm', dot: [488, 384], line: 'M488 384V486' },
  { name: 'Hộ chiếu', text: 'Thông tin đã duyệt công bố', dot: [318, 130], line: 'M318 130L372 84H400' },
];

const bud = 'M302 262C270 214 276 146 310 76C338 146 340 216 302 262Z';
const leftLeaf = 'M242 340C186 268 92 264 44 194C36 296 110 386 242 340Z';
const rightLeaf = 'M362 412C408 330 510 324 562 248C570 356 500 462 362 412Z';

export function TeaSprig() {
  return <g className="sp-sprig">
    <g className="sp-fill"><path d={bud} /><path d={leftLeaf} /><path d={rightLeaf} /></g>
    <g className="sp-draw">
      <path pathLength={1} d="M300 604C294 520 306 446 300 372C296 326 300 292 302 262" />
      <path pathLength={1} d={bud} />
      <path pathLength={1} d="M302 258C298 204 302 146 310 90M302 262C334 240 350 204 344 158" />
      <path pathLength={1} d="M300 376C284 354 264 342 242 340M300 446C318 424 338 414 362 412" />
      <path pathLength={1} d={leftLeaf} />
      <path pathLength={1} d={rightLeaf} />
    </g>
    <g className="sp-veins">
      <path pathLength={1} d="M242 340C186 312 112 268 44 194" />
      <path pathLength={1} d="M200 320Q172 326 146 346M162 298Q132 298 98 314M124 270Q102 260 68 264M196 316Q190 292 170 278M150 290Q146 264 126 256" />
      <path pathLength={1} d="M362 412C430 386 508 330 562 248" />
      <path pathLength={1} d="M404 394Q432 404 458 426M446 370Q478 374 512 390M488 336Q514 332 544 342M410 390Q414 366 436 350M458 362Q462 334 484 322" />
    </g>
  </g>;
}

export function TeaSpecimen() {
  return <figure className="sp">
    <div className="sp-plate">
      <svg viewBox="0 0 600 620" aria-hidden="true">
        <TeaSprig />
        {notes.map((note, index) => <g className="sp-lead" key={note.name} style={{ animationDelay: `${index * 5}s` }}>
          <path d={note.line} />
          <circle cx={note.dot[0]} cy={note.dot[1]} r="6" />
        </g>)}
      </svg>
      <ol>{notes.map((note, index) => <li key={note.name} style={{ animationDelay: `${index * 5}s` }}>
        <b aria-hidden="true">{index + 1}</b><strong>{note.name}</strong><span>{note.text}</span>
      </li>)}</ol>
    </div>
    <figcaption>Từ lô nguyên liệu đến hộ chiếu thành phẩm</figcaption>
  </figure>;
}
