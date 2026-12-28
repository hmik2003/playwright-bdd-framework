"""Checks the scenarios themselves. Each round starts the shop with one known bug and runs every scenario.

The round is good when at least one scenario fails, because then the scenarios found the bug.

    python scripts/planted_bugs.py            all bugs
    python scripts/planted_bugs.py delivery   one bug
"""

import os
import subprocess
import sys
import tempfile
from pathlib import Path
from xml.etree import ElementTree

BUGS = {
    "delivery": "Free delivery starts one rupee too late",
    "quantity": "The subtotal ignores the quantity",
    "coupon": "Expired coupons still work",
    "oversell": "Customers can order more than there is in stock",
    "privacy": "A customer can read someone else's order",
}


def failed_scenarios(bug: str) -> list[str]:
    with tempfile.TemporaryDirectory() as folder:
        results = Path(folder) / "results.xml"
        command = [sys.executable, "-m", "pytest", "-q", "-n", "4", "--tracing=off", f"--junitxml={results}"]
        command += os.environ.get("PYTEST_EXTRA", "").split()
        subprocess.run(command, env=os.environ | {"SHOP_BUG": bug}, stdout=subprocess.DEVNULL)
        suite = ElementTree.parse(results).getroot().find("testsuite")
    if int(suite.get("tests")) == 0 or int(suite.get("errors")) > 0:
        raise SystemExit(f"The scenarios did not run with the bug '{bug}'")
    return [case.get("name") for case in suite.iter("testcase") if case.find("failure") is not None]


wanted = sys.argv[1:] or list(BUGS)
if unknown := set(wanted) - BUGS.keys():
    raise SystemExit(f"Unknown bug: {', '.join(unknown)}. Choose from {', '.join(BUGS)}")

missed = 0
for bug in wanted:
    found_by = failed_scenarios(bug)
    missed += not found_by
    print(f"{'FOUND ' if found_by else 'MISSED'}  {BUGS[bug]}")
    for name in found_by:
        print(f"          by {name}")
sys.exit(bool(missed))
