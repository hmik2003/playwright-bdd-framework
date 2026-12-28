from playwright.sync_api import Page, expect
from pytest_bdd import given, parsers, then, when

from shop import Customer, Shop


@given("a customer with an account", target_fixture="customer")
def customer_with_account(shop: Shop) -> Customer:
    return shop.new_customer()


@given("a signed-in customer", target_fixture="customer")
def signed_in_customer(page: Page, shop: Shop) -> Customer:
    customer = shop.new_customer()
    shop.open_signed_in(page, customer)
    return customer


@when(parsers.re("they sign in with (?P<details>the right password|a wrong password|an unknown email)"))
def sign_in(page: Page, customer: Customer, details: str):
    email = "nobody@example.com" if details == "an unknown email" else customer.email
    password = "not-the-password" if details == "a wrong password" else customer.password
    page.goto("/login")
    page.get_by_label("Email").fill(email)
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Sign in").click()


@when(parsers.parse("a visitor creates an account with {mistake}"))
def create_account(page: Page, mistake: str):
    details = {"Name": "Bilal Ahmed", "Email": "bilal@example.com", "Password": "kahwa-2027"}
    details |= {
        "no name": {"Name": ""},
        "an incomplete email": {"Email": "bilal@"},
        "a short password": {"Password": "short"},
    }[mistake]
    page.goto("/register")
    for label, value in details.items():
        page.get_by_label(label).fill(value)
    page.get_by_role("button", name="Create account").click()


@when("a visitor opens the cart")
def visitor_opens_cart(page: Page):
    page.goto("/cart")


@then("they see the menu for customers")
def customer_menu(page: Page):
    expect(page.get_by_role("navigation").get_by_role("link")).to_have_text(["Shop", "Cart (0)", "My orders"])


@then("they are asked to sign in")
def asked_to_sign_in(page: Page):
    expect(page.get_by_role("heading", name="Sign in")).to_be_visible()


@then(parsers.parse('they read "{message}"'))
def they_read(page: Page, message: str):
    expect(page.get_by_role("alert")).to_have_text(message)
