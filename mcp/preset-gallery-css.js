// Shared compact styles for the two MCP app resources.
export const presetGalleryCss=`
.preset-gallery-tools{display:flex;gap:6px;margin:6px 0;align-items:center}
.preset-gallery-tools input{width:0;flex:1;min-width:0;font-size:11px}
.preview-play{padding:6px 9px;background:#30323a;color:inherit;border:1px solid #454754;border-radius:6px;white-space:nowrap;font-size:11px}
.preset-preview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:7px;max-height:310px;overflow:auto;padding:2px;overscroll-behavior:contain}
.preset-card{display:flex;flex-direction:column;align-items:stretch;min-width:0;overflow:hidden;padding:0;color:inherit;background:#191b21;border:1px solid #393b43;border-radius:7px;text-align:left;cursor:pointer}
.preset-card canvas{display:block;width:100%;height:auto;aspect-ratio:9/16;background:#17191e}
.preset-name{font-size:11px;line-height:1.25;padding:7px;min-height:30px}
.preset-card[aria-pressed=true]{border-color:#dfff61;color:#dfff61;background:#303925}
.preset-card:focus-visible,.preset-card:hover{outline:1px solid #dfff61;outline-offset:1px}
.preset-card[hidden],.preset-empty[hidden],.field[hidden]{display:none!important}
.preset-empty{font-size:11px;color:#a6a7b0}
.preset-section{margin:10px 0;border:1px solid #33363d;border-radius:8px;padding:8px}
.preset-section summary{cursor:pointer;font-weight:700;font-size:12px}
.preset-section .field{margin-top:8px}
`;
