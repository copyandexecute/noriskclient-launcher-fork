import base64, json, sys, time, stub
e = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
t = e({"alg": "HS256", "typ": "JWT"}) + "." + e({"uuid": stub.ME, "username": "ReviewTester", "iss": "NRC-Core-API", "iat": int(time.time()), "exp": int(time.time()) + 86400}) + ".c2ln"
json.dump({"accounts": [{"id": stub.ME, "username": "ReviewTester", "access_token": "fake", "refresh_token": "fake", "expires": "2030-01-01T00:00:00Z", "norisk_credentials": {"production": {"value": t}, "experimental": None}, "active": True, "ignore_child_protection_warning": True, "mc_access_token_expires": "2030-01-01T00:00:00Z"}]}, sys.stdout)
