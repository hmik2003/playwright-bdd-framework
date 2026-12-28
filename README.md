# Business rules as tests: Playwright, Pytest-BDD and Gherkin

[![Tests](https://github.com/hmik2003/playwright-bdd-framework/actions/workflows/tests.yml/badge.svg)](https://github.com/hmik2003/playwright-bdd-framework/actions/workflows/tests.yml)
[![Number of scenarios](https://img.shields.io/endpoint?url=https://hmik2003.github.io/playwright-bdd-framework/badge.json)](https://hmik2003.github.io/playwright-bdd-framework/)
![Playwright](https://img.shields.io/badge/Playwright-1.66-2EAD33?logo=playwright&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

The rules of a small online shop, written in plain English and checked in a real browser. The shop, Chai Stop, is in this repository and starts by itself.

**[Read the rules and their latest results](https://hmik2003.github.io/playwright-bdd-framework/)**

```gherkin
Rule: Delivery is free from Rs 3,000

  Scenario Outline: Delivery around the limit
    Given their cart contains <products>
    When they open the cart
    Then the subtotal is <subtotal>
    And the delivery is <delivery>

    Examples:
      | products                                        | subtotal | delivery |
      | Kashmiri Pink Tea, Clay Cup Set and Masala Chai | Rs 2,950 | Rs 250   |
      | Steel Kettle and Peshawari Kahwa                | Rs 3,000 | Free     |
      | Steel Kettle and Kashmiri Pink Tea              | Rs 3,350 | Free     |
```

## What is covered

| Feature | Rules |
| --- | --- |
| [Customer account](features/account.feature) | Sign in, create an account, and what is closed to visitors |
| [Cart and prices](features/cart.feature) | Amounts, free delivery, coupons, stock and quantity limits |
| [Checkout](features/checkout.feature) | Placing an order, required fields, and orders that stay private |

## Do the scenarios find real bugs?

CI starts the shop with a known bug and runs all scenarios. At least one of them has to fail, otherwise the job turns red.

| Planted bug | Found by the scenario |
| --- | --- |
| Free delivery starts one rupee too late | Delivery around the limit |
| The subtotal ignores the quantity | The cart adds up prices and quantities |
| Expired coupons still work | A coupon that does not work |
| Customers can order more than there is in stock | More than there are in stock |
| A customer can read someone else's order | Orders are private |

## Run it

You need Python 3.13 and Node 24. The shop has no other dependencies.

```bash
pip install -r requirements.txt
playwright install

pytest                              # Chromium
pytest --browser firefox
pytest -k coupon --headed           # watch the coupon scenarios
python scripts/planted_bugs.py      # check the scenarios with planted bugs
```

## How it is built

- **Scenarios say what the customer does, never which button is pressed.** "When they use the coupon" stays true after a redesign. Only the [steps](steps) know the page.
- **Every scenario has its own customer.** Accounts, carts and orders are made through the shop's API, so scenarios can run in any order and at the same time.
- **One step, many uses.** `their cart contains ...` works with one product, a list or a table.
- **The numbers are at the limit.** Rs 2,950, Rs 3,000 and Rs 3,350 show where free delivery begins.

```
features/   the rules, in Gherkin
steps/      what each sentence does in the browser
shop/       the shop: Node and SQLite
scripts/    planted bugs and the results page
```
