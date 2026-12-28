import re

from playwright.sync_api import Page, expect
from pytest_bdd import given, parsers, then, when

from shop import Customer, Shop


@given("their cart contains:")
def cart_from_table(shop: Shop, customer: Customer, datatable):
    for product, quantity in datatable[1:]:
        shop.put_in_cart(customer, product, int(quantity))


@given(parsers.re(r"their cart contains (?P<quantity>\d+) (?P<product>.+)"), converters={"quantity": int})
def cart_with_one_product(shop: Shop, customer: Customer, quantity: int, product: str):
    shop.put_in_cart(customer, product, quantity)


@given(parsers.re(r"their cart contains (?P<products>[A-Z].+)"))
def cart_with_products(shop: Shop, customer: Customer, products: str):
    for product in re.split(r", | and ", products):
        shop.put_in_cart(customer, product, 1)


@when("they open the cart")
def open_cart(page: Page):
    page.goto("/cart")


@when(parsers.parse('they use the coupon "{code}"'))
def use_coupon(page: Page, code: str):
    page.goto("/cart")
    page.get_by_label("Coupon").fill(code)
    page.get_by_role("button", name="Apply").click()


@when(parsers.parse("they change the quantity of {product} to {quantity:d}"))
def change_quantity(page: Page, product: str, quantity: int):
    page.goto("/cart")
    page.get_by_label(f"Quantity of {product}").fill(str(quantity))
    page.get_by_label(f"Quantity of {product}").press("Tab")


@when(parsers.parse("they look at {product} in the shop"), target_fixture="product_card")
def look_at_product(page: Page, product: str):
    page.goto("/")
    return page.get_by_role("listitem").filter(has=page.get_by_role("heading", name=product))


@then("they see these amounts:")
def amounts(page: Page, datatable):
    for name, amount in datatable:
        expect(page.get_by_test_id(name.lower())).to_have_text(amount)


@then(parsers.re("the (?P<name>subtotal|delivery|total) is (?P<amount>.+)"))
def one_amount(page: Page, name: str, amount: str):
    expect(page.get_by_test_id(name)).to_have_text(amount)


@then(parsers.parse("the cart still has {quantity:d} {product}"))
def cart_still_has(page: Page, quantity: int, product: str):
    expect(page.get_by_label(f"Quantity of {product}")).to_have_value(str(quantity))


@then(parsers.parse('it says "{text}" and cannot be added'))
def cannot_be_added(product_card, text: str):
    expect(product_card.get_by_role("button")).to_have_text(text)
    expect(product_card.get_by_role("button")).to_be_disabled()
