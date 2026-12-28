"""Starts the shop and prepares customers, carts and orders through its API."""

import os
import socket
import subprocess
import tempfile
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import requests
from playwright.sync_api import Page

SERVER = Path(__file__).parent.parent / "shop" / "server.mjs"
ADDRESS = {"Full name": "Ayesha Khan", "Phone": "+92 300 0000000", "Address": "12 Margalla Road", "City": "Islamabad"}


@dataclass
class Customer:
    email: str = field(default_factory=lambda: f"ayesha.{uuid.uuid4().hex}@example.com")
    password: str = "chai-and-samosa"
    token: str = ""


class Shop:
    def __init__(self):
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        self.url = f"http://localhost:{port}"
        self.folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        settings = {"PORT": str(port), "SHOP_DB": str(Path(self.folder.name) / "shop.db")}
        self.process = subprocess.Popen(["node", str(SERVER)], env=os.environ | settings, stdout=subprocess.DEVNULL)
        self._wait_until_open()
        self.products = {product["name"]: product["id"] for product in self._send("GET", "/products")}

    def close(self):
        self.process.terminate()
        self.process.wait()
        self.folder.cleanup()

    def new_customer(self) -> Customer:
        customer = Customer()
        data = {"name": "Ayesha Khan", "email": customer.email, "password": customer.password}
        customer.token = self._send("POST", "/users", json=data)["token"]
        return customer

    def open_signed_in(self, page: Page, customer: Customer) -> None:
        """The account scenarios use the sign-in form. All others skip it."""
        page.goto("/")
        page.evaluate("token => localStorage.setItem('token', token)", customer.token)
        page.reload()

    def put_in_cart(self, customer: Customer, product: str, quantity: int) -> None:
        self._send("PUT", f"/cart/{self.products[product]}", customer, json={"quantity": quantity})

    def place_order(self, customer: Customer) -> int:
        address = dict(zip(("fullName", "phone", "address", "city"), ADDRESS.values(), strict=True))
        return self._send("POST", "/orders", customer, json=address)["id"]

    def orders_of(self, customer: Customer) -> list:
        return self._send("GET", "/orders", customer)

    def _send(self, method: str, path: str, customer: Customer | None = None, **options):
        headers = {"Authorization": f"Bearer {customer.token}"} if customer else {}
        response = requests.request(method, f"{self.url}/api{path}", headers=headers, timeout=10, **options)
        response.raise_for_status()
        return response.json()

    def _wait_until_open(self) -> None:
        for _ in range(100):
            if self.process.poll() is not None:
                raise RuntimeError("The shop did not start. It needs Node 24 or newer.")
            try:
                requests.get(self.url, timeout=1)
                return
            except requests.ConnectionError:
                time.sleep(0.1)
        raise RuntimeError("The shop did not open within 10 seconds")
