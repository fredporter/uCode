"""Input ownership at the uCode prompt (Sprint 1, S1-2).

The runtime does not parse commands. The client renders the prompt, so it
declares whether the interpreter is at its prompt; the runtime only decides
whether a submitted line may be offered to the client (which owns the single
grammar) or must go straight to the interpreter.
"""

from __future__ import annotations

from ucode_runtime.prompt_ownership import PromptOwnership

HOST_LINE = "SONIC DEPOT STATUS"


def test_client_declares_the_prompt_and_the_enter_is_held() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(True)

    forward, submitted = ownership.feed_input(HOST_LINE)

    # Characters still reach the console so it echoes and edits normally.
    assert forward is True
    assert submitted is None
    # The Enter is held back: the client decides who owns the line.
    forward, submitted = ownership.feed_input("\r")
    assert forward is False
    assert submitted == HOST_LINE


def test_interpreter_verbs_are_offered_too_and_classified_by_the_client() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(True)
    ownership.feed_input("RUN")

    _, submitted = ownership.feed_input("\r")

    assert submitted == "RUN"


def test_lines_typed_while_a_program_runs_reach_the_interpreter_literally() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(False)  # a line was dispatched; the program is running

    forwarded: list[str] = []
    for char in HOST_LINE + "\r":
        forward, submitted = ownership.feed_input(char)
        assert submitted is None
        if forward:
            forwarded.append(char)

    assert "".join(forwarded) == HOST_LINE + "\r"


def test_prompt_mode_returns_ownership_to_the_client() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(False)
    ownership.feed_input("ignored")

    ownership.set_mode(True)
    _, submitted = ownership.feed_input("LIBRARY.LIST\r")

    assert submitted == "LIBRARY.LIST"


def test_backspace_and_cancel_edit_the_shadow_line() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(True)

    ownership.feed_input("LIBRARY.LISX")
    ownership.feed_input("\x7f")
    _, submitted = ownership.feed_input("\r")
    assert submitted == "LIBRARY.LIS"

    ownership.submitted()
    ownership.feed_input("garbage")
    ownership.feed_input("\x03")
    forward, submitted = ownership.feed_input("\r")
    assert submitted is None
    assert forward is True


def test_empty_enter_is_left_to_the_interpreter() -> None:
    ownership = PromptOwnership()
    ownership.set_mode(True)

    forward, submitted = ownership.feed_input("\r")

    assert forward is True
    assert submitted is None


def test_unknown_prompt_state_never_intercepts() -> None:
    ownership = PromptOwnership()  # no mode declared yet

    forward, submitted = ownership.feed_input(HOST_LINE + "\r")

    assert forward is True
    assert submitted is None
