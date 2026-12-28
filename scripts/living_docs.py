"""Turns the results of the scenarios into a page that anybody can read, and into the README badge.

pytest --cucumberjson=results.json
python scripts/living_docs.py results.json site
"""

import json
import sys
from html import escape
from pathlib import Path

results, site = Path(sys.argv[1]), Path(sys.argv[2])
site.mkdir(exist_ok=True)


def is_good(scenario: dict) -> bool:
    return all(step["result"]["status"] == "passed" for step in scenario["steps"])


def example(scenario: dict) -> str:
    """The row of the Examples table: "test_sign_in[chromium-a wrong password]" becomes "a wrong password"."""
    values = scenario["id"].partition("[")[2].removesuffix("]").partition("-")[2]
    return f" <small>{escape(values.replace('-', ', '))}</small>" if values else ""


def scenario_html(scenario: dict) -> str:
    steps = "".join(
        f'<li class="{escape(step["result"]["status"])}"><b>{escape(step["keyword"].strip())}</b> {escape(step["name"])}</li>'
        for step in scenario["steps"]
    )
    state = "passed" if is_good(scenario) else "failed"
    return f'<details class="{state}"><summary>{escape(scenario["name"])}{example(scenario)}</summary><ul>{steps}</ul></details>'


def feature_html(feature: dict) -> str:
    scenarios = "".join(scenario_html(scenario) for scenario in feature["elements"])
    return f"<section><h2>{escape(feature['name'])}</h2><p>{escape(feature['description'])}</p>{scenarios}</section>"


features = sorted(json.loads(results.read_text(encoding="utf-8")), key=lambda feature: feature["name"])
scenarios = [scenario for feature in features for scenario in feature["elements"]]
if not scenarios:
    raise SystemExit("There are no results")
good = sum(is_good(scenario) for scenario in scenarios)
message = f"{good} of {len(scenarios)} passed"
badge = {"schemaVersion": 1, "label": "scenarios", "message": message}
badge["color"] = "brightgreen" if good == len(scenarios) else "red"
(site / "badge.json").write_text(json.dumps(badge), encoding="utf-8")
(site / "index.html").write_text(
    f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Chai Stop rules: {message}</title>
<style>
  body {{ max-width: 46rem; margin: 3rem auto; padding: 0 1.25rem; font: 1.05rem/1.6 system-ui, sans-serif; color: #1f2937; }}
  h2 {{ margin: 2.5rem 0 0; }}
  section > p {{ margin: 0.2rem 0 1rem; }}
  details {{ border-bottom: 1px solid #cbd5e1; padding: 0.6rem 0; }}
  summary {{ cursor: pointer; }}
  summary::before {{ content: "passed"; float: right; color: #166534; font-weight: 600; }}
  .failed summary::before {{ content: "failed"; color: #b91c1c; }}
  small {{ display: block; margin-left: 1.1rem; font-size: 0.92rem; color: #475569; }}
  ul {{ margin: 0.5rem 0; padding-left: 1.4rem; list-style: none; }}
  li.failed {{ color: #b91c1c; }}
  a {{ color: #14532d; }}
</style>
</head>
<body>
<h1>What Chai Stop promises its customers</h1>
<p>{message} in the latest run on the main branch. Open a scenario to read its steps.</p>
{"".join(feature_html(feature) for feature in features)}
<p><a href="https://github.com/hmik2003/playwright-bdd-framework">Code on GitHub</a></p>
</body>
</html>
""",
    encoding="utf-8",
)
print(message)
