// ภาพประกอบหลังบ้าน วาดเป็น SVG ในโค้ด (ไม่มีไฟล์รูปให้โหลดเพิ่ม) สีอยู่ใน panel-theme.css
// อาคารเป็นภาพสมมติ ไม่ได้จำลองอาคารจริงของมหาวิทยาลัย

/** อาคารเรียน: วาดจากมุมซ้ายล่าง (0,0) ขึ้นไป กว้าง 200 สูงราว 140 */
function Building({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const windows = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) windows.push(<rect key={`${row}-${col}`} x={12 + col * 26} y={-92 + row * 28} width="17" height="19" rx="2" />);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path className="art-roof" d="M-8-104 100-142 208-104Z" />
      <path className="art-wall" d="M0-104H200V0H0Z" />
      <path className="art-shade" d="M150-104H200V0H150Z" />
      <g className="art-glass">{windows}</g>
      <path className="art-wall" d="M78-40H122V0H78Z" />
      <path className="art-door" d="M86-32H114V0H86Z" />
    </g>
  );
}

function Tree({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className="art-trunk" d={`M-2 ${-r * 0.6}H2V0H-2Z`} />
      <circle className="art-leaf-dark" cx={-r * 0.55} cy={-r * 0.95} r={r * 0.7} />
      <circle className="art-leaf-dark" cx={r * 0.6} cy={-r * 0.9} r={r * 0.66} />
      <circle className="art-leaf" cx="0" cy={-r * 1.3} r={r * 0.8} />
    </g>
  );
}

/** วิวท้ายเมนูข้าง */
export function SidebarArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 288 150" preserveAspectRatio="xMidYMax slice" className={`campus-art ${className}`}>
      <Building x={128} y={128} s={0.62} />
      <Building x={14} y={132} s={0.72} />
      <Tree x={18} y={134} r={20} />
      <Tree x={168} y={134} r={17} />
      <Tree x={262} y={134} r={23} />
      <path className="art-hill" d="M0 122C70 102 150 142 288 112V150H0Z" />
      <path className="art-hill-front" d="M0 136C90 120 170 152 288 130V150H0Z" />
    </svg>
  );
}
