class PromptOwnership:
    """Decide whether a submitted line belongs to the host or the interpreter.

    Ownership is not inferred from output snapshots. The client renders the
    prompt, so it tells the runtime when the interpreter is at its prompt
    (``atPrompt``) and when a program is running. While a program runs —
    including one waiting on INPUT — every byte goes straight to the
    interpreter, so host verbs are never intercepted mid-program.
    """

    def __init__(self) -> None:
        # The client declares the prompt state; until it does, every line goes
        # to the interpreter rather than being intercepted.
        self.idle = False
        self.line = ""
        self.clear_length = 0

    def feed_input(self, data: str) -> tuple[bool, str | None]:
        """Return ``(forward_to_interpreter, submitted_line)`` for one input chunk."""
        if not self.idle:
            return True, None

        for char in data:
            if char in "\r\n":
                if self.line.strip():
                    return False, self.line
                continue
            if char in "\b\x7f":
                self.line = self.line[:-1]
                continue
            if char == "\x03":
                self.line = ""
                continue
            if char.isprintable():
                self.line += char
        return True, None

    def set_mode(self, at_prompt: bool) -> None:
        """The client is authoritative about the interpreter's prompt state."""
        self.idle = bool(at_prompt)
        if at_prompt:
            self.line = ""

    def hold_for_clear(self) -> None:
        """Remember how much echoed text a host command leaves to cancel."""
        self.clear_length = len(self.line)
        self.line = ""

    def take_clear(self) -> str:
        erase = "\x7f" * self.clear_length
        self.clear_length = 0
        return erase

    def submitted(self) -> None:
        self.line = ""
