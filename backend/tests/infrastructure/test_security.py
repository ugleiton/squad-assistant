from app.infrastructure.security import ScryptPasswordHasher


def test_password_hash_is_salted_and_verifiable():
    hasher = ScryptPasswordHasher()
    first, second = hasher.hash("pässword"), hasher.hash("pässword")
    assert first != second and "pässword" not in first
    assert hasher.verify("pässword", first) and hasher.verify("pässword", second)
    assert not hasher.verify("password", first)
