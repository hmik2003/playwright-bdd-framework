Feature: Checkout
  A customer gives an address and receives an order number.

  Background:
    Given a signed-in customer
    And their cart contains 1 Karak Chai

  Scenario: Place an order
    When they order with a complete address
    Then they see an order number and the city "Islamabad"
    And the order of Rs 700 is in their list
    And their cart is empty

  Scenario Outline: The address is not complete
    When they order without a <field>
    Then they read "<message>"
    And nothing was ordered

    Examples:
      | field     | message               |
      | full name | Full name is required |
      | phone     | Phone is required     |
      | address   | Address is required   |
      | city      | City is required      |

  Scenario: Orders are private
    Given they placed an order
    When another customer opens that order
    Then the other customer reads "Order not found"
