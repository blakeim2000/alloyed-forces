"""Compile validated parallel-agent assessments into JSON, Markdown, sortable HTML, and 3D viewer reports."""

from __future__ import annotations

import html
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote


STATUS_ORDER = {"confirmed": 0, "suspected": 1, "inconclusive": 2, "not_detected": 3, "not_visible": 4}
STATUS_LABEL = {
    "confirmed": "CONFIRMED",
    "suspected": "SUSPECTED",
    "inconclusive": "INCONCLUSIVE",
    "not_detected": "CLEARED (Not Detected)",
    "not_visible": "NOT PHOTOGRAPHED",
}
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}
TTF_ORDER = {"immediate": 0, "short_term": 1, "medium_term": 2, "long_term": 3, "unknown": 4}
TTF_LABEL = {
    "immediate": "Immediate",
    "short_term": "Short-term",
    "medium_term": "Medium-term",
    "long_term": "Long-term",
    "unknown": "Unknown / Event-driven",
}


def _normalize_validated_item(item: dict[str, Any], idx: int) -> dict[str, Any]:
    """Ensure every validated failure mode has consistent priority, severity, risk, and TTF fields."""
    out = dict(item)
    sev = str(out.get("severity") or "medium").lower()
    if sev not in SEVERITY_ORDER:
        sev = "medium"
    out["severity"] = sev
    default_sev_score = {"critical": 9, "high": 7, "medium": 5, "low": 2}[sev]
    out["severity_score"] = int(out.get("severity_score") or default_sev_score)
    out["likelihood_score"] = int(out.get("likelihood_score") or (7 if out.get("status") == "confirmed" else 5 if out.get("status") == "suspected" else 3))
    out["risk_score"] = int(out.get("risk_score") or (out["severity_score"] * out["likelihood_score"]))
    ttf_bucket = str(out.get("ttf_bucket") or "unknown").lower()
    if ttf_bucket not in TTF_ORDER:
        ttf_bucket = "unknown"
    out["ttf_bucket"] = ttf_bucket
    default_ttf_hrs = {"immediate": 0.5, "short_term": 10.0, "medium_term": 100.0, "long_term": 1000.0, "unknown": 9999.0}[ttf_bucket]
    try:
        out["ttf_hours_min"] = float(out["ttf_hours_min"]) if out.get("ttf_hours_min") is not None else default_ttf_hrs
    except (TypeError, ValueError):
        out["ttf_hours_min"] = default_ttf_hrs
    out["time_to_failure_estimate"] = out.get("time_to_failure_estimate") or TTF_LABEL[ttf_bucket]
    out["ttf_rationale"] = out.get("ttf_rationale") or ""
    out["assessment_basis"] = out.get("assessment_basis") or (
        "visual_confirmed" if out.get("status") == "confirmed"
        else "visual_suspected" if out.get("status") == "suspected"
        else "visual_cleared" if out.get("status") == "not_detected"
        else "unphotographed_gap"
    )
    out["priority_rank"] = int(out.get("priority_rank") or (idx + 1))
    return out


def _compound_part_filter(comp: dict[str, Any]) -> set[str] | None:
    """Apply hardware part constraints where a compound mode explicitly depends on specific parts."""
    cid = comp.get("id", "")
    if cid == "C-5":
        return {"M6", "P9", "P10", "F1"}
    if cid == "C-9":
        return {"P1", "P2", "F3"}
    if cid == "C-3":
        return {"E1", "E3", "F3", "P1", "P11"}
    return None


def compute_compound_rollups(
    validated_modes: list[dict[str, Any]],
    tree: dict[str, Any],
) -> list[dict[str, Any]]:
    """Roll up confirmed/suspected leaf findings into Compound/System failure modes (C-1..C-9)."""
    active_by_mode: dict[str, list[dict[str, Any]]] = {}
    for item in validated_modes:
        if item.get("status") in ("confirmed", "suspected"):
            active_by_mode.setdefault(item["failure_mode_id"], []).append(item)

    rollups = []
    for comp in tree.get("compounds", []):
        part_filter = _compound_part_filter(comp)
        triggered = []
        for mid in comp.get("referenced_modes", []):
            for finding in active_by_mode.get(mid, []):
                part_tokens = {p.strip() for p in str(finding.get("part_id", "")).replace("/", ",").split(",") if p.strip()}
                if part_filter is not None and not part_tokens.intersection(part_filter):
                    continue
                triggered.append(finding)
        if not triggered:
            continue
        highest = min(triggered, key=lambda x: STATUS_ORDER.get(x.get("status", "inconclusive"), 99))["status"]
        max_risk = max(t.get("risk_score", 0) for t in triggered)
        soonest_ttf = min(t.get("ttf_hours_min", 9999.0) for t in triggered)
        affected_parts = sorted({t["part_id"] for t in triggered if t.get("part_id")})
        rollups.append(
            {
                "compound_id": comp["id"],
                "title": comp["title"],
                "why": comp["why"],
                "risk_level": "critical" if max_risk >= 70 else "high" if highest == "confirmed" or max_risk >= 45 else "moderate",
                "max_risk_score": max_risk,
                "soonest_ttf_hours": soonest_ttf,
                "highest_leaf_status": highest,
                "affected_parts": affected_parts,
                "triggered_by": [
                    {
                        "failure_mode_id": t["failure_mode_id"],
                        "part_id": t["part_id"],
                        "status": t["status"],
                        "severity": t.get("severity", "medium"),
                        "time_to_failure_estimate": t.get("time_to_failure_estimate", ""),
                        "summary": t.get("summary", ""),
                    }
                    for t in triggered
                ],
                "recommended_checks": [f"{d['code']}: {d['detail']}" for d in comp.get("detections", [])],
            }
        )
    rollups.sort(key=lambda r: (-r["max_risk_score"], r["soonest_ttf_hours"], r["compound_id"]))
    return rollups


def build_part_matrix(
    validated_modes: list[dict[str, Any]],
    image_tags_by_file: dict[str, Any],
    tree: dict[str, Any],
) -> list[dict[str, Any]]:
    """Build per-part coverage & status matrix across all SO-101 catalog parts."""
    catalog = tree.get("parts_catalog", {})
    photos_per_part: dict[str, list[str]] = {}
    primary_photos_per_part: dict[str, list[str]] = {}
    for fname, info in image_tags_by_file.items():
        for pid in info.get("parts", []):
            photos_per_part.setdefault(pid, []).append(fname)
        for pid in info.get("primary_parts", []):
            primary_photos_per_part.setdefault(pid, []).append(fname)

    findings_per_part: dict[str, list[dict[str, Any]]] = {}
    for item in validated_modes:
        raw_pid = str(item.get("part_id") or "")
        for tok in [p.strip() for p in raw_pid.replace("/", ",").split(",") if p.strip()]:
            if tok in catalog:
                findings_per_part.setdefault(tok, []).append(item)

    matrix = []
    for pid, meta in catalog.items():
        photos = sorted(set(photos_per_part.get(pid, [])))
        primary_photos = sorted(set(primary_photos_per_part.get(pid, [])))
        p_findings = findings_per_part.get(pid, [])
        if not photos and not p_findings:
            overall = "not_visible"
        elif not p_findings:
            overall = "not_detected" if primary_photos else "inconclusive"
        else:
            overall = min(p_findings, key=lambda x: STATUS_ORDER.get(x.get("status", "inconclusive"), 99))["status"]
        max_risk = max((f.get("risk_score", 0) for f in p_findings), default=0)
        soonest = min((f.get("ttf_hours_min", 9999.0) for f in p_findings), default=9999.0)
        matrix.append(
            {
                "part_id": pid,
                "part_name": meta["name"],
                "category": meta["category"],
                "link": meta["link"],
                "joint": meta["joint"],
                "photo_count": len(photos),
                "photos": photos,
                "overall_status": overall,
                "max_risk_score": max_risk,
                "soonest_ttf_hours": soonest,
                "findings": [
                    {
                        "failure_mode_id": f["failure_mode_id"],
                        "status": f["status"],
                        "severity": f.get("severity", "medium"),
                        "risk_score": f.get("risk_score", 0),
                        "time_to_failure_estimate": f.get("time_to_failure_estimate", ""),
                        "confidence": f.get("confidence", "medium"),
                        "summary": f.get("summary", ""),
                    }
                    for f in p_findings
                ],
            }
        )
    return matrix


def compile_report_bundle(
    *,
    repo_root: Path,
    prompt: str,
    images_dir: Path,
    tree: dict[str, Any],
    plan: dict[str, Any],
    image_tags: dict[str, Any],
    image_assessments: list[dict[str, Any]],
    validation: dict[str, Any],
    run_id: str | None = None,
) -> dict[str, Path]:
    """Write report.json, summary.md, sortable report.html (versioned + latest), and viewer/inspection_report.json."""
    now = datetime.now(timezone.utc)
    if not run_id:
        run_id = now.strftime("%Y%m%d-%H%M%S")

    raw_validated = validation.get("validated_failure_modes", [])
    normalized = [_normalize_validated_item(x, i) for i, x in enumerate(raw_validated)]
    validated_modes = sorted(
        normalized,
        key=lambda x: (
            x.get("priority_rank", 999),
            -x.get("risk_score", 0),
            SEVERITY_ORDER.get(x.get("severity", "medium"), 99),
            x.get("ttf_hours_min", 9999.0),
        ),
    )
    # Re-assign clean sequential priority ranks 1..N
    for idx, item in enumerate(validated_modes, start=1):
        item["priority_rank"] = idx

    tags_by_file = image_tags.get("by_file") if isinstance(image_tags, dict) and "by_file" in image_tags else image_tags.get("images", {})
    if isinstance(tags_by_file, list):
        tags_by_file = {e.get("file", ""): {"parts": [p["id"] if isinstance(p, dict) else p for p in e.get("parts", [])]} for e in tags_by_file}

    compounds = compute_compound_rollups(validated_modes, tree)
    part_matrix = build_part_matrix(validated_modes, tags_by_file, tree)

    covered_mode_ids = sorted({m["failure_mode_id"] for m in validated_modes if m.get("failure_mode_id") in tree.get("modes_by_id", {})})
    all_tree_mode_ids = [m["id"] for m in tree.get("modes", [])]
    missing_mode_ids = [mid for mid in all_tree_mode_ids if mid not in covered_mode_ids]

    counts = {
        "images_tagged": len(tags_by_file),
        "images_assessed": len(image_assessments),
        "modes_targeted": len(plan.get("selected_mode_ids", [])),
        "tree_modes_covered": len(covered_mode_ids),
        "tree_modes_total": len(all_tree_mode_ids),
        "entries_total": len(validated_modes),
        "confirmed": sum(1 for x in validated_modes if x.get("status") == "confirmed"),
        "suspected": sum(1 for x in validated_modes if x.get("status") == "suspected"),
        "inconclusive": sum(1 for x in validated_modes if x.get("status") == "inconclusive"),
        "cleared": sum(1 for x in validated_modes if x.get("status") == "not_detected"),
        "critical": sum(1 for x in validated_modes if x.get("severity") == "critical"),
        "high_severity": sum(1 for x in validated_modes if x.get("severity") == "high"),
        "immediate_ttf": sum(1 for x in validated_modes if x.get("ttf_bucket") == "immediate"),
        "short_term_ttf": sum(1 for x in validated_modes if x.get("ttf_bucket") == "short_term"),
    }

    report = {
        "schema_version": 2,
        "run_id": run_id,
        "generated_at": now.isoformat(),
        "prompt": prompt,
        "is_broad": bool(plan.get("is_broad", False)),
        "images_dir": str(images_dir),
        "failure_tree_source": "docs/failure_tree.html",
        "image_tags_source": str(images_dir / "image_tags.json"),
        "targeted_failure_modes": [
            {
                "id": m["id"],
                "title": m["title"],
                "category": m["category"],
                "mechanism": m["mechanism"],
            }
            for m in plan.get("selected_modes", [])
        ],
        "tree_coverage": {
            "covered_mode_ids": covered_mode_ids,
            "missing_mode_ids": missing_mode_ids,
        },
        "counts": counts,
        "executive_summary": validation.get("executive_summary", ""),
        "validated_failure_modes": validated_modes,
        "false_positives_filtered": validation.get("false_positives_filtered", []),
        "coverage_gaps": validation.get("coverage_gaps", []),
        "recommended_next_captures": validation.get("recommended_next_captures", []),
        "compound_rollups": compounds,
        "part_matrix": part_matrix,
        "image_assessments": image_assessments,
    }

    reports_dir = repo_root / "reports"
    run_dir = reports_dir / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    json_text = json.dumps(report, indent=2)
    md_text = render_markdown(report)
    html_text_run = render_html(report, asset_prefix="../../")
    html_text_latest = render_html(report, asset_prefix="../")

    run_json = run_dir / "report.json"
    run_md = run_dir / "summary.md"
    run_html = run_dir / "report.html"
    run_json.write_text(json_text, encoding="utf-8")
    run_md.write_text(md_text, encoding="utf-8")
    run_html.write_text(html_text_run, encoding="utf-8")

    latest_json = reports_dir / "latest_report.json"
    latest_md = reports_dir / "latest_summary.md"
    latest_html = reports_dir / "latest_report.html"
    latest_json.write_text(json_text, encoding="utf-8")
    latest_md.write_text(md_text, encoding="utf-8")
    latest_html.write_text(html_text_latest, encoding="utf-8")

    viewer_report_path = repo_root / "viewer" / "inspection_report.json"
    viewer_payload = {
        "schema_version": 2,
        "run_id": run_id,
        "generated_at": report["generated_at"],
        "prompt": prompt,
        "counts": counts,
        "executive_summary": report["executive_summary"],
        "targeted_failure_modes": report["targeted_failure_modes"],
        "validated_failure_modes": validated_modes,
        "compound_rollups": compounds,
        "coverage_gaps": report["coverage_gaps"],
        "part_statuses": {p["part_id"]: p["overall_status"] for p in part_matrix},
    }
    viewer_report_path.write_text(json.dumps(viewer_payload, indent=2), encoding="utf-8")

    return {
        "run_json": run_json,
        "run_md": run_md,
        "run_html": run_html,
        "latest_json": latest_json,
        "latest_md": latest_md,
        "latest_html": latest_html,
        "viewer_json": viewer_report_path,
    }


def render_markdown(report: dict[str, Any]) -> str:
    c = report["counts"]
    vmodes = report.get("validated_failure_modes", [])

    def esc_cell(s: Any) -> str:
        return str(s or "").replace("\n", " ").replace("|", "\\|")

    lines = [
        "# SO-101 Exhaustive Failure Mode Assessment & Priority Report",
        "",
        f"- **Run ID:** `{report['run_id']}`",
        f"- **Generated:** `{report['generated_at']}`",
        f"- **Prompt:** `\"{report['prompt']}\"`",
        f"- **Failure Mode Source:** `docs/failure_tree.html` ({c['tree_modes_covered']}/{c['tree_modes_total']} unique failure modes covered across {c['entries_total']} ranked entries)",
        f"- **Images Assessed:** {c['images_assessed']} / {c['images_tagged']} tagged images",
        "",
        "## Summary Counts",
        "",
        "| Confirmed | Suspected | Inconclusive | Cleared | Critical Sev | High Sev | Immediate TTF | Short-Term TTF |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| **{c['confirmed']}** | **{c['suspected']}** | {c['inconclusive']} | {c['cleared']} | **{c['critical']}** | **{c['high_severity']}** | **{c['immediate_ttf']}** | **{c['short_term_ttf']}** |",
        "",
    ]

    if report.get("executive_summary"):
        lines += ["## Executive Summary", "", report["executive_summary"], ""]

    # 1. Master Priority-Ranked Table
    lines += [
        "## 1. Exhaustive Priority-Ranked Failure Modes (Sorted by Risk & Urgency)",
        "",
        "> Tip: Open `reports/latest_report.html` in a browser for interactive one-click sorting by **Priority**, **Severity**, **Time to Failure (Soonest First)**, **Risk Score**, or **Status**.",
        "",
        "| Rank | Mode | Part | Status | Severity | Risk (S×L) | Est. Time to Failure | Evidence Photos | Finding & Mitigation |",
        "|---:|---|---|---|---|---:|---|---|---|",
    ]
    for m in vmodes:
        photos = ", ".join(f"`{p}`" for p in m.get("evidence_photos", [])[:4])
        if len(m.get("evidence_photos", [])) > 4:
            photos += f" (+{len(m['evidence_photos']) - 4})"
        photos = photos or "—"
        sev = f"**{m['severity'].upper()}** ({m['severity_score']}/10)"
        risk = f"**{m['risk_score']}** ({m['severity_score']}×{m['likelihood_score']})"
        ttf = f"**{TTF_LABEL.get(m['ttf_bucket'], m['ttf_bucket'])}** — {esc_cell(m['time_to_failure_estimate'])}"
        detail = esc_cell(m.get("summary", ""))
        if m.get("recommended_action"):
            detail += f" **Fix:** {esc_cell(m['recommended_action'])}"
        lines.append(
            f"| #{m['priority_rank']} | `{m['failure_mode_id']}` {esc_cell(m['failure_mode_title'])} | "
            f"`{m['part_id']}` {esc_cell(m['part_name'])} | **{STATUS_LABEL.get(m['status'], m['status'])}** | "
            f"{sev} | {risk} | {ttf} | {photos} | {detail} |"
        )
    lines.append("")

    # 2. Sorted by Time to Failure (Soonest First)
    by_ttf = sorted(
        vmodes,
        key=lambda x: (TTF_ORDER.get(x["ttf_bucket"], 9), x["ttf_hours_min"], -x["risk_score"], x["priority_rank"]),
    )
    lines += [
        "## 2. Ranked by Time to Failure (Soonest to Fail First)",
        "",
        "| TTF Horizon | Min Hrs | Mode & Part | Status | Severity | Why It Fails in This Window |",
        "|---|---:|---|---|---|---|",
    ]
    for m in by_ttf:
        hrs = "—" if m["ttf_hours_min"] >= 9000 else f"{m['ttf_hours_min']:g}h"
        lines.append(
            f"| **{esc_cell(m['time_to_failure_estimate'])}** | {hrs} | "
            f"`{m['failure_mode_id']}` on `{m['part_id']}` ({esc_cell(m['part_name'])}) | "
            f"{STATUS_LABEL.get(m['status'], m['status'])} | {m['severity'].upper()} | "
            f"{esc_cell(m.get('ttf_rationale') or m.get('summary', ''))} |"
        )
    lines.append("")

    # 3. Sorted by Severity (Critical -> High -> Medium -> Low)
    by_sev = sorted(
        vmodes,
        key=lambda x: (SEVERITY_ORDER.get(x["severity"], 9), -x["severity_score"], -x["risk_score"], x["ttf_hours_min"]),
    )
    lines += [
        "## 3. Ranked by Severity (Critical → Low)",
        "",
        "| Severity | Risk | Mode & Part | Status | Est. Time to Failure | Immediate Action |",
        "|---|---:|---|---|---|---|",
    ]
    for m in by_sev:
        lines.append(
            f"| **{m['severity'].upper()}** ({m['severity_score']}/10) | {m['risk_score']} | "
            f"`{m['failure_mode_id']}` {esc_cell(m['failure_mode_title'])} · `{m['part_id']}` | "
            f"{STATUS_LABEL.get(m['status'], m['status'])} | {esc_cell(m['time_to_failure_estimate'])} | "
            f"{esc_cell(m.get('recommended_action', ''))} |"
        )
    lines.append("")

    if report.get("compound_rollups"):
        lines += ["## 4. Compound / System Failure Roll-Up (`failure_tree.html` §3)", ""]
        for comp in report["compound_rollups"]:
            parts = ", ".join(f"`{p}`" for p in comp["affected_parts"])
            lines += [
                f"### `{comp['compound_id']}` — {comp['title']} *(risk: {comp['risk_level']}, max score: {comp['max_risk_score']})*",
                f"- **Mechanism:** {comp['why']}",
                f"- **Affected parts:** {parts}",
                "- **Triggered by:** " + "; ".join(
                    f"`{t['failure_mode_id']}` on `{t['part_id']}` ({t['status']}, {t['severity']}, {t['time_to_failure_estimate']})"
                    for t in comp["triggered_by"]
                ),
                "- **Verification checks:** " + " · ".join(comp["recommended_checks"]),
                "",
            ]

    if report.get("false_positives_filtered"):
        lines += ["## 5. False Positives & Artifacts Filtered", ""]
        for fp in report["false_positives_filtered"]:
            lines.append(f"- **{fp.get('image', '?')} ({fp.get('part_id', '?')}):** {fp.get('reason', '')}")
        lines.append("")

    if report.get("coverage_gaps") or report.get("recommended_next_captures"):
        lines += ["## 6. Coverage Gaps & Recommended Follow-Up Captures / Checks", ""]
        for gap in report.get("coverage_gaps", []):
            lines.append(f"- **Gap:** {gap}")
        for cap in report.get("recommended_next_captures", []):
            lines.append(f"- **Action/Capture:** {cap}")
        lines.append("")

    lines += ["## 7. Per-Part Health & Photo Coverage Matrix", ""]
    lines += ["| Part ID | Name | Joint | Photos | Max Risk | Status |", "|---|---|---|---:|---:|---|"]
    for p in report.get("part_matrix", []):
        status = "Not photographed" if (p["photo_count"] == 0 and p["overall_status"] == "not_visible") else STATUS_LABEL.get(p["overall_status"], p["overall_status"])
        lines.append(f"| `{p['part_id']}` | {p['part_name']} | `{p['joint']}` | {p['photo_count']} | {p['max_risk_score']} | {status} |")
    lines.append("")

    return "\n".join(lines)


def render_html(report: dict[str, Any], asset_prefix: str = "../") -> str:
    esc = html.escape
    c = report["counts"]

    # Embed sanitized JSON data so the page supports live client-side sorting, filtering, and search
    embedded = json.dumps(
        {
            "assetPrefix": asset_prefix,
            "validated": report.get("validated_failure_modes", []),
            "compounds": report.get("compound_rollups", []),
            "partMatrix": report.get("part_matrix", []),
            "falsePositives": report.get("false_positives_filtered", []),
            "gaps": report.get("coverage_gaps", []),
            "captures": report.get("recommended_next_captures", []),
        }
    ).replace("</", "<\\/")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>SO-101 Failure Mode Priority & TTF Report — {esc(report['run_id'])}</title>
<style>
  :root {{
    --bg:#121419; --card:#1b1e26; --card2:#151820; --border:#2b303c; --text:#e8ebf0; --muted:#9aa3b2;
    --critical:#ef4444; --high:#f97316; --medium:#eab308; --low:#38bdf8;
    --confirmed:#e53935; --suspected:#f59e0b; --inconclusive:#64748b; --cleared:#10b981; --compound:#8b5cf6; --mode:#3b82f6;
  }}
  * {{ box-sizing: border-box; }}
  body {{ font: 13.5px/1.5 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; background: var(--bg); color: var(--text); margin: 0; padding: 24px; }}
  .wrap {{ max-width: 1240px; margin: 0 auto; }}
  h1 {{ font-size: 22px; margin: 0 0 4px; }}
  h2 {{ font-size: 16px; margin: 26px 0 10px; border-bottom: 1px solid var(--border); padding-bottom: 6px; }}
  .sub {{ color: var(--muted); font-size: 12.5px; margin: 0 0 14px; }}
  .links {{ display: flex; gap: 14px; margin-bottom: 14px; font-size: 12.5px; }}
  .links a {{ color: #60a5fa; text-decoration: none; }}
  .links a:hover {{ text-decoration: underline; }}
  .prompt-box {{ background: var(--card); border: 1px solid var(--border); border-left: 4px solid var(--mode); border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; }}
  .kpis {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 10px; margin-bottom: 18px; }}
  .kpi {{ background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 10px; text-align: center; }}
  .kpi .v {{ font-size: 24px; font-weight: 700; line-height: 1.2; }}
  .kpi .l {{ font-size: 10.5px; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin-top: 2px; }}

  .toolbar {{ display: flex; flex-wrap: wrap; gap: 8px; align-items: center; background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; position: sticky; top: 8px; z-index: 10; }}
  .toolbar .lbl {{ font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin-right: 2px; }}
  .toolbar .sep {{ width: 1px; height: 22px; background: var(--border); margin: 0 4px; }}
  .btn {{ background: #262b36; color: var(--text); border: 1px solid #394050; border-radius: 6px; padding: 5px 10px; font: inherit; font-size: 12px; cursor: pointer; }}
  .btn:hover {{ background: #313746; }}
  .btn.active {{ background: #2f6fde; border-color: #2f6fde; color: #fff; font-weight: 600; }}
  .search {{ margin-left: auto; background: #121419; color: var(--text); border: 1px solid #394050; border-radius: 6px; padding: 5px 9px; font: inherit; font-size: 12px; min-width: 190px; }}

  .badge {{ display: inline-block; font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 10px; color: #fff; white-space: nowrap; }}
  .b-confirmed {{ background: var(--confirmed); }}
  .b-suspected {{ background: var(--suspected); color: #111; }}
  .b-inconclusive {{ background: var(--inconclusive); }}
  .b-not_detected {{ background: var(--cleared); color: #052e16; }}
  .b-not_visible {{ background: #374151; color: #cbd5e1; }}
  .b-mode {{ background: var(--mode); }}
  .b-compound {{ background: var(--compound); }}
  .sev-critical {{ background: var(--critical); }}
  .sev-high {{ background: var(--high); color: #111; }}
  .sev-medium {{ background: var(--medium); color: #111; }}
  .sev-low {{ background: var(--low); color: #082f49; }}
  .ttf-immediate {{ background: #7f1d1d; color: #fecaca; border: 1px solid #ef4444; }}
  .ttf-short_term {{ background: #78350f; color: #fde68a; border: 1px solid #f59e0b; }}
  .ttf-medium_term {{ background: #1e3a5f; color: #bfdbfe; border: 1px solid #3b82f6; }}
  .ttf-long_term {{ background: #064e3b; color: #a7f3d0; border: 1px solid #10b981; }}
  .ttf-unknown {{ background: #272c36; color: #cbd5e1; border: 1px solid #475569; }}

  .finding-card {{ background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 13px 15px; margin-bottom: 10px; border-left: 4px solid var(--border); }}
  .finding-card.sev-border-critical {{ border-left-color: var(--critical); }}
  .finding-card.sev-border-high {{ border-left-color: var(--high); }}
  .finding-card.sev-border-medium {{ border-left-color: var(--medium); }}
  .finding-card.sev-border-low {{ border-left-color: var(--low); }}
  .fc-head {{ display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }}
  .rank-pill {{ font-weight: 700; font-size: 13px; color: #93c5fd; min-width: 28px; }}
  .risk-pill {{ margin-left: auto; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }}
  .risk-pill b {{ color: var(--text); }}
  .fc-title {{ font-size: 12.5px; color: var(--muted); margin-top: 3px; }}
  .fc-body {{ margin: 7px 0 5px; }}
  .fc-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; background: var(--card2); border: 1px solid var(--border); border-radius: 7px; padding: 8px 10px; font-size: 12px; }}
  .fc-grid b {{ color: #cbd5e1; }}
  .fc-action {{ font-size: 12.5px; color: #bfdbfe; margin: 7px 0 0; }}
  .thumbs {{ display: flex; gap: 8px; flex-wrap: wrap; margin-top: 9px; }}
  .thumb {{ display: flex; flex-direction: column; align-items: center; text-decoration: none; color: var(--muted); font-size: 10.5px; background: #101217; border: 1px solid var(--border); border-radius: 6px; padding: 3px; }}
  .thumb img {{ width: 96px; height: 72px; object-fit: cover; border-radius: 4px; margin-bottom: 2px; }}

  table {{ width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }}
  th, td {{ padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--border); font-size: 12.5px; vertical-align: top; }}
  th {{ color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; background: #161820; cursor: pointer; user-select: none; }}
  th:hover {{ color: #fff; }}
  code {{ background: #262b36; padding: 1px 5px; border-radius: 4px; font-size: 11.5px; }}
  .comp-card {{ background: var(--card); border: 1px solid var(--border); border-left: 4px solid var(--compound); border-radius: 9px; padding: 12px 15px; margin-bottom: 10px; }}
  @media (max-width: 780px) {{ .fc-grid {{ grid-template-columns: 1fr; }} }}
</style>
</head>
<body>
<div class="wrap">
  <h1>SO-101 Exhaustive Failure Mode Assessment &amp; Priority Report</h1>
  <p class="sub">Run <code>{esc(report['run_id'])}</code> · Generated {esc(report['generated_at'])} · Coverage: <b>{c['tree_modes_covered']}/{c['tree_modes_total']}</b> failure modes from <code>docs/failure_tree.html</code></p>
  <div class="links">
    <a href="{asset_prefix}viewer/failures.html" target="_blank" style="color:#f97316;font-weight:600">⚡ Open 3D Failure Mode Explorer ↗</a>
    <a href="{asset_prefix}docs/failure_tree.html" target="_blank">Open Failure Mode Tree ↗</a>
    <a href="{asset_prefix}viewer/index.html" target="_blank">Open 3D CAD Viewer ↗</a>
    <a href="latest_summary.md" target="_blank">Markdown Summary ↗</a>
    <a href="latest_report.json" target="_blank">Raw JSON ↗</a>
  </div>

  <div class="prompt-box">
    <b>Assessment Goal:</b> <code>{esc(report['prompt'])}</code>
    {f'<p style="margin:8px 0 0;color:#d6dce6">{esc(report["executive_summary"])}</p>' if report.get("executive_summary") else ''}
  </div>

  <div class="kpis">
    <div class="kpi"><div class="v" style="color:var(--confirmed)">{c['confirmed']}</div><div class="l">Confirmed</div></div>
    <div class="kpi"><div class="v" style="color:var(--suspected)">{c['suspected']}</div><div class="l">Suspected</div></div>
    <div class="kpi"><div class="v" style="color:var(--critical)">{c['critical']}</div><div class="l">Critical Sev</div></div>
    <div class="kpi"><div class="v" style="color:var(--high)">{c['high_severity']}</div><div class="l">High Sev</div></div>
    <div class="kpi"><div class="v" style="color:#fca5a5">{c['immediate_ttf']}</div><div class="l">Immediate TTF</div></div>
    <div class="kpi"><div class="v" style="color:#fde68a">{c['short_term_ttf']}</div><div class="l">Short-Term TTF</div></div>
    <div class="kpi"><div class="v" style="color:var(--cleared)">{c['cleared']}</div><div class="l">Cleared</div></div>
    <div class="kpi"><div class="v">{c['tree_modes_covered']}/{c['tree_modes_total']}</div><div class="l">Tree Modes</div></div>
  </div>

  <h2>Exhaustive Failure Modes — Sortable by Priority, Severity &amp; Time to Failure</h2>
  <div class="toolbar">
    <span class="lbl">Sort:</span>
    <button class="btn active" data-sort="priority">Priority Rank</button>
    <button class="btn" data-sort="severity">Severity (Critical→Low)</button>
    <button class="btn" data-sort="ttf">Time to Failure (Soonest)</button>
    <button class="btn" data-sort="risk">Risk Score (S×L)</button>
    <button class="btn" data-sort="status">Status</button>
    <span class="sep"></span>
    <span class="lbl">Filter:</span>
    <button class="btn active" data-filter="all">All</button>
    <button class="btn" data-filter="active">Confirmed / Suspected</button>
    <button class="btn" data-filter="soon">Immediate / Short-Term</button>
    <button class="btn" data-filter="gap">Needs Capture / Telemetry</button>
    <button class="btn" data-filter="cleared">Cleared</button>
    <span class="sep"></span>
    <button class="btn" id="toggle-view">Compact Table</button>
    <input class="search" id="search-box" placeholder="Search mode, part, text…">
  </div>
  <div id="count-line" class="sub"></div>
  <div id="modes-container"></div>

  <h2>Compound / System Failure Roll-Up</h2>
  <div id="compounds-container"></div>

  <h2>False Positives Filtered</h2>
  <ul id="fp-list"></ul>

  <h2>Coverage Gaps &amp; Recommended Next Captures / Telemetry Checks</h2>
  <ul id="gaps-list"></ul>

  <h2>Per-Part Health &amp; Photo Coverage Matrix</h2>
  <table>
    <thead><tr><th>Part ID</th><th>Part Name</th><th>Joint</th><th>Photos</th><th>Max Risk</th><th>Status</th></tr></thead>
    <tbody id="matrix-body"></tbody>
  </table>
</div>

<script>
const DATA = {embedded};
const SEV_ORD = {{ critical: 0, high: 1, medium: 2, low: 3 }};
const ST_ORD = {{ confirmed: 0, suspected: 1, inconclusive: 2, not_detected: 3, not_visible: 4 }};
const TTF_ORD = {{ immediate: 0, short_term: 1, medium_term: 2, long_term: 3, unknown: 4 }};
const ST_LBL = {{ confirmed: 'CONFIRMED', suspected: 'SUSPECTED', inconclusive: 'INCONCLUSIVE', not_detected: 'CLEARED', not_visible: 'NOT PHOTOGRAPHED' }};

let sortKey = 'priority';
let filterKey = 'all';
let tableView = false;
let query = '';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }}[c]));

function sortedFiltered() {{
  let list = [...DATA.validated];
  if (filterKey === 'active') list = list.filter(x => x.status === 'confirmed' || x.status === 'suspected');
  else if (filterKey === 'soon') list = list.filter(x => x.ttf_bucket === 'immediate' || x.ttf_bucket === 'short_term');
  else if (filterKey === 'gap') list = list.filter(x => x.status === 'inconclusive' || x.assessment_basis === 'unphotographed_gap' || x.assessment_basis === 'telemetry_or_functional_only');
  else if (filterKey === 'cleared') list = list.filter(x => x.status === 'not_detected');

  if (query) {{
    const q = query.toLowerCase();
    list = list.filter(x => JSON.stringify(x).toLowerCase().includes(q));
  }}

  list.sort((a, b) => {{
    if (sortKey === 'severity') {{
      return (SEV_ORD[a.severity] ?? 9) - (SEV_ORD[b.severity] ?? 9) || (b.severity_score - a.severity_score) || (b.risk_score - a.risk_score) || (a.ttf_hours_min - b.ttf_hours_min);
    }}
    if (sortKey === 'ttf') {{
      return (TTF_ORD[a.ttf_bucket] ?? 9) - (TTF_ORD[b.ttf_bucket] ?? 9) || (a.ttf_hours_min - b.ttf_hours_min) || (b.risk_score - a.risk_score);
    }}
    if (sortKey === 'risk') {{
      return (b.risk_score - a.risk_score) || (SEV_ORD[a.severity] ?? 9) - (SEV_ORD[b.severity] ?? 9) || (a.ttf_hours_min - b.ttf_hours_min);
    }}
    if (sortKey === 'status') {{
      return (ST_ORD[a.status] ?? 9) - (ST_ORD[b.status] ?? 9) || (b.risk_score - a.risk_score);
    }}
    return (a.priority_rank - b.priority_rank) || (b.risk_score - a.risk_score);
  }});
  return list;
}}

function renderModes() {{
  const list = sortedFiltered();
  document.getElementById('count-line').textContent = `Showing ${{list.length}} of ${{DATA.validated.length}} ranked failure mode entries · sorted by ${{sortKey}}`;
  const box = document.getElementById('modes-container');

  if (tableView) {{
    box.innerHTML = `<table>
      <thead><tr>
        <th>#</th><th>Mode</th><th>Part</th><th>Status</th><th>Severity</th><th>Risk (S×L)</th><th>Time to Failure</th><th>Summary &amp; Action</th>
      </tr></thead>
      <tbody>${{list.map(m => `<tr>
        <td><b>#${{m.priority_rank}}</b></td>
        <td><span class="badge b-mode">${{esc(m.failure_mode_id)}}</span><div style="color:var(--muted);font-size:11.5px;margin-top:2px">${{esc(m.failure_mode_title)}}</div></td>
        <td><code>${{esc(m.part_id)}}</code><div style="color:var(--muted);font-size:11.5px">${{esc(m.part_name)}}</div></td>
        <td><span class="badge b-${{esc(m.status)}}">${{esc(ST_LBL[m.status] || m.status)}}</span></td>
        <td><span class="badge sev-${{esc(m.severity)}}">${{esc(m.severity.toUpperCase())}} ${{m.severity_score}}/10</span></td>
        <td><b>${{m.risk_score}}</b> <span style="color:var(--muted)">(${{m.severity_score}}×${{m.likelihood_score}})</span></td>
        <td><span class="badge ttf-${{esc(m.ttf_bucket)}}">${{esc(m.time_to_failure_estimate)}}</span></td>
        <td>${{esc(m.summary)}}<div style="color:#93c5fd;margin-top:3px"><b>Action:</b> ${{esc(m.recommended_action)}}</div></td>
      </tr>`).join('')}}</tbody></table>`;
    return;
  }}

  box.innerHTML = list.map(m => {{
    const thumbs = (m.evidence_photos || []).map(f => {{
      const href = DATA.assetPrefix + 'viewer/photos/' + encodeURIComponent(f);
      return `<a class="thumb" href="${{href}}" target="_blank"><img src="${{href}}" alt="${{esc(f)}}" loading="lazy"><span>${{esc(f)}}</span></a>`;
    }}).join('');
    return `<div class="finding-card sev-border-${{esc(m.severity)}}">
      <div class="fc-head">
        <span class="rank-pill">#${{m.priority_rank}}</span>
        <span class="badge b-${{esc(m.status)}}">${{esc(ST_LBL[m.status] || m.status)}}</span>
        <span class="badge sev-${{esc(m.severity)}}">${{esc(m.severity.toUpperCase())}} (${{m.severity_score}}/10)</span>
        <span class="badge ttf-${{esc(m.ttf_bucket)}}">⏱ ${{esc(m.time_to_failure_estimate)}}</span>
        <span class="badge b-mode">${{esc(m.failure_mode_id)}}</span>
        <b>${{esc(m.part_id)}} · ${{esc(m.part_name)}}</b>
        <span class="risk-pill">Risk <b>${{m.risk_score}}</b> (${{m.severity_score}}×${{m.likelihood_score}}) · ${{esc(m.assessment_basis)}}</span>
      </div>
      <div class="fc-title">${{esc(m.failure_mode_title)}} · joint: <code>${{esc(m.joint)}}</code> · confidence: ${{esc(m.confidence)}}</div>
      <p class="fc-body">${{esc(m.summary)}}</p>
      <div class="fc-grid">
        <div><b>Time-to-Failure Rationale:</b> ${{esc(m.ttf_rationale || '—')}}</div>
        <div><b>Cross-Image / Audit Validation:</b> ${{esc(m.cross_image_notes || '—')}}</div>
      </div>
      <p class="fc-action"><b>Recommended Action:</b> ${{esc(m.recommended_action)}}</p>
      ${{thumbs ? `<div class="thumbs">${{thumbs}}</div>` : ''}}
    </div>`;
  }}).join('');
}}

document.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {{
  document.querySelectorAll('[data-sort]').forEach(x => x.classList.toggle('active', x === b));
  sortKey = b.dataset.sort;
  renderModes();
}});
document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {{
  document.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('active', x === b));
  filterKey = b.dataset.filter;
  renderModes();
}});
document.getElementById('toggle-view').onclick = e => {{
  tableView = !tableView;
  e.target.classList.toggle('active', tableView);
  e.target.textContent = tableView ? 'Card View' : 'Compact Table';
  renderModes();
}};
document.getElementById('search-box').oninput = e => {{ query = e.target.value.trim(); renderModes(); }};

document.getElementById('compounds-container').innerHTML = DATA.compounds.map(cp => `
  <div class="comp-card">
    <div class="fc-head">
      <span class="badge b-compound">${{esc(cp.compound_id)}}</span>
      <b>${{esc(cp.title)}}</b>
      <span class="badge sev-${{cp.risk_level === 'critical' ? 'critical' : cp.risk_level === 'high' ? 'high' : 'medium'}}">${{esc(cp.risk_level.toUpperCase())}}</span>
      <span class="risk-pill">Max Leaf Risk <b>${{cp.max_risk_score}}</b></span>
    </div>
    <p class="fc-body">${{esc(cp.why)}}</p>
    <div style="font-size:12px;color:var(--muted)"><b>Affected parts:</b> ${{cp.affected_parts.map(p => `<code>${{esc(p)}}</code>`).join(' ')}} · <b>Triggered by:</b> ${{cp.triggered_by.map(t => `${{esc(t.failure_mode_id)}} on ${{esc(t.part_id)}} (${{esc(t.status)}})`).join('; ')}}</div>
  </div>`).join('') || '<p class="sub">No active compound risks triggered.</p>';

document.getElementById('fp-list').innerHTML = DATA.falsePositives.map(fp =>
  `<li><b>${{esc(fp.image)}} (${{esc(fp.part_id)}}):</b> ${{esc(fp.reason)}}</li>`
).join('') || '<li class="sub">None filtered.</li>';

document.getElementById('gaps-list').innerHTML = [
  ...DATA.gaps.map(g => `<li><b>Gap:</b> ${{esc(g)}}</li>`),
  ...DATA.captures.map(c => `<li><b>Next Capture / Check:</b> ${{esc(c)}}</li>`),
].join('');

document.getElementById('matrix-body').innerHTML = DATA.partMatrix.map(p => `<tr>
  <td><code>${{esc(p.part_id)}}</code></td>
  <td>${{esc(p.part_name)}}</td>
  <td><code>${{esc(p.joint)}}</code></td>
  <td>${{p.photo_count}}</td>
  <td><b>${{p.max_risk_score}}</b></td>
  <td><span class="badge b-${{esc(p.overall_status)}}">${{esc(ST_LBL[p.overall_status] || p.overall_status)}}</span></td>
</tr>`).join('');

renderModes();
</script>
</body>
</html>
"""
