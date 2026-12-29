from safarnama_api.review.auth import hash_password, verify_password


def test_passwords() -> None:
    first, second = hash_password("made-up phrase"), hash_password("made-up phrase")
    assert first != second  # salted
    assert len(first) <= 200
    assert verify_password("made-up phrase", first)
    assert not verify_password("made-up Phrase", first)
