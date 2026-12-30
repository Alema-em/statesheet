export const SHEET_CSS = `
:root {
  color: #17223B;
  background: #E4E9EC;
  font-family: Archivo, sans-serif;
  font-stretch: 100%;
  font-weight: 400;
  line-height: 1.35;
}
* { box-sizing: border-box; }
html, body { margin: 0; background: #E4E9EC; }
body { padding: 28px 28px 48px; }
h1, h2, p, th, td, button { margin: 0; font: inherit; }
h1 {
  font-size: clamp(2.2rem, 4vw, 3.4rem);
  font-weight: 500;
  font-stretch: 125%;
  letter-spacing: -0.02em;
  text-align: left;
}
.mast {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: baseline;
}
.summary, .date, .note, .quiet, .keys {
  color: #56627A;
}
.date { margin-top: 6px; }
.table-wrap {
  margin-top: 28px;
  overflow: auto;
}
table {
  border-collapse: separate;
  border-spacing: 0;
  width: 100%;
}
th, td {
  text-align: left;
  vertical-align: top;
  padding: 8px 6px;
  background: #E4E9EC;
}
thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  border-bottom: 1px solid #C3CCD6;
}
.state-head {
  display: block;
  font-stretch: 75%;
  font-weight: 600;
  font-size: 0.95rem;
}
.note {
  display: block;
  margin-top: 4px;
  font-weight: 400;
  font-stretch: 100%;
  font-size: 0.78rem;
  color: #56627A;
}
.screen-col {
  position: sticky;
  left: 0;
  z-index: 3;
  min-width: 72px;
  padding-right: 8px;
}
thead .screen-col { z-index: 4; }
.normal-col { padding-right: 20px; }
.state-col { padding-left: 8px; }
tbody tr + tr td { border-top: 1px solid #C3CCD6; }
.path {
  display: block;
  padding-top: 8px;
  font-stretch: 90%;
  font-weight: 500;
}
.frame {
  display: block;
  width: 100%;
  max-width: 280px;
  aspect-ratio: 16 / 10;
  padding: 6px;
  border: 0;
  background: #FFFFFF;
  color: inherit;
  cursor: pointer;
  text-align: left;
}
.frame:focus-visible {
  outline: 2px solid #17223B;
  outline-offset: 2px;
}
.frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #FFFFFF;
}
.fail {
  display: flex;
  align-items: center;
  height: 100%;
  color: #C92A17;
  font-size: 0.82rem;
}
.blocked {
  margin-top: 36px;
  padding-top: 16px;
  border-top: 1px solid #C3CCD6;
}
.blocked h2 {
  font-size: 1rem;
  font-weight: 600;
  font-stretch: 90%;
  margin-bottom: 8px;
}
.blocked li { color: #17223B; }
dialog {
  width: min(1120px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  border: 0;
  padding: 20px;
  background: #E4E9EC;
  color: #17223B;
}
dialog::backdrop { background: rgb(23 34 59 / 0.45); }
.viewer-label {
  margin-bottom: 12px;
  font-stretch: 90%;
  font-weight: 500;
}
.viewer-mount {
  background: #FFFFFF;
  padding: 16px;
}
.viewer-mount img {
  display: block;
  width: 100%;
  max-height: calc(100vh - 160px);
  height: auto;
  object-fit: contain;
  background: #FFFFFF;
}
.viewer-fail {
  min-height: 240px;
  display: flex;
  align-items: center;
  color: #C92A17;
}
.viewer-fail[hidden],
.viewer-mount img[hidden] { display: none; }
.keys { margin-top: 12px; font-size: 0.88rem; }
@media (max-width: 720px) {
  body { padding: 18px 14px 32px; }
  .mast { flex-direction: column; gap: 4px; }
  table { width: max-content; }
  .frame { width: 168px; }
}
@media (prefers-reduced-motion: reduce) {
  * { scroll-behavior: auto; }
}
`.trim();
