#!/bin/sh
set -e
cd invoice
python3 test_invoice.py
python3 test_rules.py
