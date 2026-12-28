import { outlinePath, SHAPES } from "../gl/boardShape.js";

const FILL = [["#f3efe2", "#04222b"], ["#ffb071", "#04222b"], ["#eaf3ee", "#1c7f72"]];

/** Flat drawing of a board, from the same outline as the 3D one. */
export default function BoardSvg({ index, className = "" }) {
  const [base, band] = FILL[index];
  const id = "board-" + index;
  return (
    <svg aria-hidden="true" viewBox="-16 -1 32 102" className={className} style={{ height: `${SHAPES[index].scale * 100}%` }}>
      <clipPath id={id}><path d={outlinePath(index)} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M-20 0h40v100h-40z" fill={base} />
        <path d={index === 2 ? "M-20 34L0 16l20 18v20L0 36l-20 18z" : index ? "M-20 30h40v28h-40z" : "M-20 0h40v20h-40z"} fill={band} />
        <path d="M0 0v100" stroke="#7a4a28" strokeWidth=".3" />
      </g>
    </svg>
  );
}
