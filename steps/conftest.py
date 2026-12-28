import pytest

from shop import Shop

pytest_plugins = ["account_steps", "cart_steps", "checkout_steps"]


@pytest.fixture(scope="session")
def shop():
    shop = Shop()
    yield shop
    shop.close()


@pytest.fixture(scope="session")
def base_url(shop):
    return shop.url


@pytest.fixture(autouse=True)
def _short_wait(page):
    page.set_default_timeout(5_000)
