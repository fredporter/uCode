"""Deterministic text input, local logic and replies for Terminal and OK Assistant."""

from __future__ import annotations

import ast
import math
import operator
import re

MAX_INPUT = 512
HELP = (
    'Try: calculate (6 + 1) * 6\n'
    '     is 42 >= 40?\n'
    '     PRINT "Hello"\n'
    '     count words in a short line\n'
    '     uppercase this text'
)
BINARY = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.Mod: operator.mod,
}
COMPARE = {
    ast.Eq: operator.eq, ast.NotEq: operator.ne, ast.Lt: operator.lt,
    ast.LtE: operator.le, ast.Gt: operator.gt, ast.GtE: operator.ge,
}
EXPRESSION = re.compile(r"[0-9.()+*/%<>=! \t-]+")
CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f]")


def _number(value: int | float) -> int | float:
    if abs(value) > 10**100 or not math.isfinite(value):
        raise ValueError("Numbers must be finite and within 1e100.")
    return value


def _evaluate(node: ast.AST) -> int | float | bool:
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return _number(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.UAdd, ast.USub):
        value = _evaluate(node.operand)
        if type(value) is not bool:
            return value if isinstance(node.op, ast.UAdd) else -value
    if isinstance(node, ast.BinOp) and type(node.op) in BINARY:
        left, right = _evaluate(node.left), _evaluate(node.right)
        if type(left) is not bool and type(right) is not bool:
            return _number(BINARY[type(node.op)](left, right))
    if isinstance(node, ast.Compare) and len(node.ops) == 1 and type(node.ops[0]) in COMPARE:
        left, right = _evaluate(node.left), _evaluate(node.comparators[0])
        if type(left) is not bool and type(right) is not bool:
            return COMPARE[type(node.ops[0])](left, right)
    raise ValueError("Use numbers, + - * / %, parentheses or a comparison.")


def reply(text: str, *, verbose: bool = False) -> str:
    text = text.strip()
    if len(text) > MAX_INPUT:
        return f"Enter up to {MAX_INPUT} characters."
    if not text or text.casefold() in {"help", "?", "what can you do?"}:
        return HELP
    if CONTROL.search(text):
        return "Enter one line of plain text."
    for prefix, transform, explanation in (
        ("count words in ", lambda value: str(len(value.split())), "Counted whitespace-separated words."),
        ("uppercase ", str.upper, "Converted the text to uppercase."),
        ("echo ", str, "Returned the supplied text."),
    ):
        if text.casefold().startswith(prefix):
            result = transform(text[len(prefix):])
            return f"{explanation}\n{result}" if verbose else result

    command = re.match(r"^(calculate|what is|is|print)\s+(.+)$", text, re.IGNORECASE)
    expression = (command[2] if command else text).strip().removesuffix("?").rstrip()
    if command and command[1].casefold() == "print" and re.fullmatch(r'"[^"]*"', expression):
        value = expression[1:-1]
        return f"Printed the supplied text.\n{value}" if verbose else value
    if EXPRESSION.fullmatch(expression):
        expression = re.sub(r"(?<![<>=!])=(?!=)", "==", expression.replace("<>", "!="))
        try:
            value = _evaluate(ast.parse(expression, mode="eval").body)
        except ZeroDivisionError:
            return "Cannot divide by zero."
        except (SyntaxError, RecursionError):
            return "Check the expression. Try calculate 6 * 7."
        except ValueError as exc:
            return str(exc)
        result = ("Yes" if value else "No") if type(value) is bool else str(value)
        return f"Evaluated {expression}.\n{result}" if verbose else result
    return "I don't have a local rule for that.\n" + HELP
