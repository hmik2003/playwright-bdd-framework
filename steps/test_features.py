"""Turns every scenario in the features folder into a test."""

from pytest_bdd import scenarios

scenarios("../features")
