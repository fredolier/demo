"""The rest of the rules of invoice.py: lines, discount, rounding, refusals."""

import invoice


def raises_value_error(lines, vat_percent=20, discount_percent=0):
    try:
        invoice.total(lines, vat_percent, discount_percent)
    except ValueError:
        return True
    return False


# the total of a line is quantity x unit price
assert invoice.total([(3, 333)], 0) == (999, 0, 999)
assert invoice.total([(2, 1000), (1, 500)], 0) == (2500, 0, 2500)

# the discount is taken on the total before tax, the VAT on the total after it
assert invoice.total([(1, 1000)], 20, 50) == (500, 100, 600)

# a half cent goes up, above and below it goes to the nearest
assert invoice.rounded(50, 100) == 1, "a half cent goes up"
assert invoice.rounded(49, 100) == 0
assert invoice.rounded(150, 100) == 2, "1.5 cents are 2"
assert invoice.rounded(250, 100) == 3, "2.5 cents are 3"
assert invoice.rounded(251, 100) == 3

# a discount that is not a whole cent is rounded too
assert invoice.total([(1, 1001)], 0, 10) == (901, 0, 901), "100.1 cents of discount are 100"

# an invoice without a line is refused
assert raises_value_error([]), "an empty invoice is refused"

# a negative quantity is refused
assert raises_value_error([(1, 1000), (-1, 500)]), "a negative quantity is refused"
assert raises_value_error([(-2, 1000)]), "a negative quantity is refused"

print("all rules passed")
