from pathlib import Path
ROOT = Path("/Users/lc/web_app/(web)marketing_bot")

icons_path = ROOT / "src/components/icons.tsx"
icons = icons_path.read_text()
if "RadarIcon" not in icons:
    icons = icons.rstrip() + """

export function RadarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
    </svg>
  );
}
"""
    icons_path.write_text(icons + "\n")
    print("icons updated")
else:
    print("icons already has RadarIcon")

shell_path = ROOT / "src/components/AppShell.tsx"
shell = shell_path.read_text()
if "/targets" not in shell:
    shell = shell.replace(
        'import { GearIcon, GridIcon, HomeIcon, LinkIcon, Mark } from "./icons";',
        'import { GearIcon, GridIcon, HomeIcon, LinkIcon, Mark, RadarIcon } from "./icons";',
    )
    shell = shell.replace(
        '{ href: "/library", label: "Library", icon: GridIcon },',
        '{ href: "/library", label: "Library", icon: GridIcon },\n  { href: "/targets", label: "Targets", icon: RadarIcon },',
    )
    shell = shell.replace(
        "const active = pathname === link.href;",
        'const active = link.href === "/" ? pathname === "/" : pathname === link.href || pathname.startsWith(link.href + "/");',
    )
    shell_path.write_text(shell)
    print("AppShell updated")
else:
    print("AppShell already has targets")

css_path = ROOT / "src/app/globals.css"
css = css_path.read_text()
marker = "/* targets watch list */"
if marker not in css:
    extra = """

""" + marker + """
.targets-page { padding-bottom: 64px; }
.targets-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
  align-items: start;
}
.targets-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.targets-add, .targets-list, .targets-approvals, .targets-detail {
  padding: 16px;
}
.targets-add h2, .targets-list h2, .targets-approvals h2, .targets-detail h2 {
  margin: 0;
  font-size: 18px;
  letter-spacing: -0.03em;
}
.targets-add .field input {
  width: 100%;
  border: 0;
  background: var(--prompt-bg);
  border-radius: 14px;
  padding: 12px;
  font-size: 16px;
  outline: none;
  color: var(--ink);
}
.targets-ok { border: 1px solid color-mix(in srgb, var(--green) 35%, transparent); }
.targets-warn { border: 1px solid color-mix(in srgb, var(--orange) 45%, transparent); color: var(--ink); }
.watch-list { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.watch-list > li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
}
.watch-row {
  border: 0;
  text-align: left;
  background: var(--prompt-bg);
  border-radius: 14px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--ink);
  min-width: 0;
}
.watch-row strong { font-size: 14px; letter-spacing: -0.02em; }
.watch-row span { font-size: 12px; color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.watch-row.on { outline: 1px solid color-mix(in srgb, var(--accent) 55%, transparent); background: color-mix(in srgb, var(--accent) 14%, var(--prompt-bg)); }
.watch-row-actions { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.watch-row-actions .btn-quiet { min-height: 32px; padding: 0 10px; font-size: 12px; }
.targets-detail-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.target-profile {
  display: flex; gap: 12px; align-items: flex-start; margin: 12px 0;
}
.target-profile img, .target-avatar {
  width: 56px; height: 56px; border-radius: 16px; object-fit: cover; background: var(--fill); flex: none;
}
.target-avatar { display: grid; place-items: center; font-weight: 700; color: var(--mute); }
.target-profile strong { display: block; font-size: 16px; letter-spacing: -0.02em; }
.target-profile p { margin: 2px 0 0; color: var(--mute); font-size: 13px; line-height: 1.35; }
.target-bio { color: var(--ink) !important; }
.target-insights h3, .target-posts h3, .approval-history h3 {
  margin: 14px 0 8px; font-size: 14px; letter-spacing: -0.02em;
}
.insight-stats {
  list-style: none; margin: 0 0 10px; padding: 0;
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
}
.insight-stats li {
  background: var(--prompt-bg); border-radius: 14px; padding: 10px;
  display: flex; flex-direction: column; gap: 2px;
}
.insight-stats strong { font-size: 16px; letter-spacing: -0.03em; }
.insight-stats span { font-size: 11px; color: var(--mute); }
.hashtag-row { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
.hashtag-row span {
  font-size: 12px; font-weight: 650; padding: 4px 8px; border-radius: 999px;
  background: var(--fill); color: var(--ink);
}
.post-insight-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.post-insight-list > li {
  padding: 12px; border-radius: 16px; background: var(--prompt-bg);
}
.post-insight-meta {
  display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; color: var(--faint); margin-bottom: 6px;
}
.post-insight-list p { margin: 0 0 8px; font-size: 14px; line-height: 1.4; white-space: pre-wrap; }
.post-insight-list a { font-size: 12px; font-weight: 650; color: var(--accent); }
.reply-draft-field { margin-top: 10px; }
.approval-list { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.approval-card {
  padding: 12px; border-radius: 16px; background: var(--prompt-bg);
}
.approval-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.approval-top strong { font-size: 14px; }
.approval-top em { font-style: normal; font-size: 11px; font-weight: 700; color: var(--orange); }
.approval-meta { margin: 4px 0 0; font-size: 12px; color: var(--mute); }
.approval-body { margin: 8px 0; font-size: 14px; line-height: 1.4; white-space: pre-wrap; }
.approval-actions { display: flex; gap: 8px; margin-top: 8px; }
.approval-history ul { margin: 0; padding-left: 18px; color: var(--mute); font-size: 12px; line-height: 1.45; }
.empty { margin: 10px 0 0; color: var(--mute); font-size: 14px; line-height: 1.4; }

@media (max-width: 980px) {
  .targets-grid { grid-template-columns: 1fr; }
  .insight-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
"""
    css_path.write_text(css + extra)
    print("css appended")
else:
    print("css already has targets")

print("done")
