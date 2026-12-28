from playwright.sync_api import Browser, Page, expect
from pytest_bdd import given, parsers, then, when

from shop import ADDRESS, Customer, Shop


def order(page: Page, address: dict):
    page.goto("/checkout")
    for label, value in address.items():
        page.get_by_label(label).fill(value)
    page.get_by_role("button", name="Place order").click()


@given("they placed an order", target_fixture="order_page")
def placed_order(shop: Shop, customer: Customer) -> str:
    return f"/orders/{shop.place_order(customer)}"


@when("they order with a complete address")
def order_complete(page: Page):
    order(page, ADDRESS)


@when(parsers.parse("they order without a {field}"))
def order_without(page: Page, field: str):
    assert field.capitalize() in ADDRESS
    order(page, ADDRESS | {field.capitalize(): ""})


@when("another customer opens that order", target_fixture="other_page")
def other_customer_opens(browser: Browser, shop: Shop, order_page: str):
    context = browser.new_context(base_url=shop.url)
    page = context.new_page()
    shop.open_signed_in(page, shop.new_customer())
    page.goto(order_page)
    yield page
    context.close()


@then(parsers.parse('they see an order number and the city "{city}"'))
def order_number(page: Page, city: str):
    expect(page.get_by_role("heading", level=1)).to_contain_text("Order ")
    expect(page.get_by_role("status")).to_contain_text(f"We will deliver to {city}.")


@then(parsers.parse("the order of {amount} is in their list"))
def order_in_list(page: Page, amount: str):
    page.get_by_role("link", name="My orders").click()
    expect(page.get_by_role("row").filter(has_text=amount)).to_have_count(1)


@then("their cart is empty")
def cart_is_empty(page: Page):
    expect(page.get_by_role("link", name="Cart (0)")).to_be_visible()


@then("nothing was ordered")
def nothing_ordered(shop: Shop, customer: Customer):
    assert shop.orders_of(customer) == []


@then(parsers.parse('the other customer reads "{message}"'))
def other_customer_reads(other_page: Page, message: str):
    expect(other_page.get_by_role("alert")).to_have_text(message)
