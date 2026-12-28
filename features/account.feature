Feature: Customer account
  Only signed-in customers can order, so that every order has an owner.

  Scenario: Sign in with the right password
    Given a customer with an account
    When they sign in with the right password
    Then they see the menu for customers

  Scenario Outline: Sign in with wrong details
    Given a customer with an account
    When they sign in with <mistake>
    Then they read "Email or password is wrong"

    Examples:
      | mistake           |
      | a wrong password  |
      | an unknown email  |

  Scenario Outline: Create an account with a mistake
    When a visitor creates an account with <mistake>
    Then they read "<message>"

    Examples:
      | mistake             | message                                 |
      | no name             | Name is required                        |
      | an incomplete email | Email address is not valid              |
      | a short password    | Password must have at least 8 characters |

  Scenario: A visitor cannot open the cart
    When a visitor opens the cart
    Then they are asked to sign in
