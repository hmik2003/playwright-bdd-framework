Feature: Cart and prices
  Customers see the full price before they order.

  Background:
    Given a signed-in customer

  Scenario: The cart adds up prices and quantities
    Given their cart contains:
      | product        | quantity |
      | Karak Chai     | 2        |
      | Peshawari Kahwa | 1       |
    When they open the cart
    Then they see these amounts:
      | Subtotal | Rs 1,500 |
      | Delivery | Rs 250   |
      | Total    | Rs 1,750 |

  Rule: Delivery is free from Rs 3,000

    Scenario Outline: Delivery around the limit
      Given their cart contains <products>
      When they open the cart
      Then the subtotal is <subtotal>
      And the delivery is <delivery>

      Examples:
        | products                                         | subtotal | delivery |
        | Kashmiri Pink Tea, Clay Cup Set and Masala Chai  | Rs 2,950 | Rs 250   |
        | Steel Kettle and Peshawari Kahwa                 | Rs 3,000 | Free     |
        | Steel Kettle and Kashmiri Pink Tea               | Rs 3,350 | Free     |

  Rule: A coupon works until its last day

    Scenario: A valid coupon lowers the total
      Given their cart contains 2 Masala Chai
      When they use the coupon "CHAI10"
      Then they see these amounts:
        | Subtotal | Rs 1,000 |
        | Discount | -Rs 100  |
        | Delivery | Rs 250   |
        | Total    | Rs 1,150 |

    Scenario Outline: A coupon that does not work
      Given their cart contains 2 Masala Chai
      When they use the coupon "<coupon>"
      Then they read "<message>"
      And the total is Rs 1,250

      Examples:
        | coupon   | message                    |
        | WINTER25 | This coupon has expired    |
        | FREE100  | This coupon does not exist |

  Rule: A customer can order at most 10 of one product, and never more than there are

    Scenario: More than 10
      Given their cart contains 2 Masala Chai
      When they change the quantity of Masala Chai to 11
      Then they read "Quantity must be between 1 and 10"
      And the cart still has 2 Masala Chai

    Scenario: More than there are in stock
      Given their cart contains 1 Steel Kettle
      When they change the quantity of Steel Kettle to 4
      Then they read "Only 3 left"
      And the cart still has 1 Steel Kettle

    Scenario: Sold out
      When they look at Saffron Kahwa in the shop
      Then it says "Sold out" and cannot be added
