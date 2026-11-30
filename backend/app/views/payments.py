from typing import Annotated

from pydantic import StringConstraints

UpiId = Annotated[str, StringConstraints(
    strip_whitespace=True,
    max_length=320,
    pattern=r"^$|^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$",
)]
