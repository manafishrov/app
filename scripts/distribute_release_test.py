"""Store tokens must verify and release notes must fit each store."""

import base64
import importlib.util
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch


SPEC = importlib.util.spec_from_file_location(
    "distribute_release", Path(__file__).with_name("distribute-release.py")
)
assert SPEC is not None and SPEC.loader is not None
distribute = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(distribute)

TAG = "v1.1.0-rc.9"
URL = f"https://github.com/manafishrov/app/releases/tag/{TAG}"


def _decode(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def _raw_to_der(raw: bytes) -> bytes:
    def integer(value: bytes) -> bytes:
        value = value.lstrip(b"\0") or b"\0"
        if value[0] & 0x80:
            value = b"\0" + value
        return bytes([0x02, len(value)]) + value

    body = integer(raw[:32]) + integer(raw[32:])
    return bytes([0x30, len(body)]) + body


def _openssl(*args: str) -> None:
    subprocess.run(["openssl", *args], check=True, capture_output=True)


class ReleaseNotesTests(unittest.TestCase):
    def test_keeps_notes_that_fit(self):
        self.assertEqual(distribute.release_notes(" Fixes toasts. \n", TAG, 500), "Fixes toasts.")

    def test_links_the_release_without_notes(self):
        self.assertEqual(distribute.release_notes("", TAG, 500), f"{TAG}: {URL}")

    def test_cuts_long_notes_at_a_sentence(self):
        notes = "First sentence. " + "word " * 200 + "end."
        result = distribute.release_notes(notes, TAG, 500)
        self.assertEqual(result, f"First sentence. Full notes: {URL}")

    def test_drops_markdown_marks(self):
        notes = "**Flash all ESCs** stays available. Set `MOCK__PORT=9100`."
        self.assertEqual(
            distribute.release_notes(notes, TAG, 500),
            "Flash all ESCs stays available. Set MOCK__PORT=9100.",
        )

    def test_cuts_long_notes_without_sentences(self):
        result = distribute.release_notes("word " * 200, TAG, 500)
        self.assertEqual(len(result), 500)
        self.assertTrue(result.endswith(f"… Full notes: {URL}"))


class RequestTests(unittest.TestCase):
    def send(self, **kwargs):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = b'{"ok": true}'
        with patch("urllib.request.urlopen", return_value=response) as urlopen:
            self.assertEqual(distribute.request("POST", "https://store", "TOKEN", **kwargs), {"ok": True})
        return urlopen.call_args.args[0]

    def test_sends_json_bodies(self):
        sent = self.send(body={"track": "beta"})
        self.assertEqual(sent.get_header("Content-type"), "application/json")
        self.assertEqual(sent.get_header("Authorization"), "Bearer TOKEN")
        self.assertEqual(json.loads(sent.data), {"track": "beta"})

    def test_sends_forms(self):
        sent = self.send(form={"grant_type": "jwt", "assertion": "a.b.c"})
        self.assertEqual(sent.get_header("Content-type"), "application/x-www-form-urlencoded")
        self.assertEqual(sent.data, b"grant_type=jwt&assertion=a.b.c")


class StoreVersionTests(unittest.TestCase):
    def test_strips_prerelease_and_build(self):
        self.assertEqual(distribute.store_version("v1.1.0-rc.5+2"), "1.1.0")
        self.assertEqual(distribute.store_version("v1.0.18"), "1.0.18")


class StableTests(unittest.TestCase):
    @patch.dict("os.environ", {"PRERELEASE": "false"})
    def test_tells_stable_from_pre_releases(self):
        self.assertTrue(distribute.is_stable("v1.2.0"))
        self.assertTrue(distribute.is_stable("v1.2.0+3"))
        self.assertFalse(distribute.is_stable("v1.2.0-rc.7"))

    def test_a_release_marked_as_pre_release_is_not_stable(self):
        with patch.dict("os.environ", {"PRERELEASE": "true"}):
            self.assertFalse(distribute.is_stable("v1.2.0"))


class PlayTests(unittest.TestCase):
    def tracks(self, tag: str) -> list[str]:
        account = {
            "client_email": "ci@example.com",
            "token_uri": "https://token",
            "private_key": "KEY",
        }
        responses = {"https://token": {"access_token": "TOKEN"}}

        def request(method, url, token=None, body=None, form=None):
            if url in responses:
                return responses[url]
            if url.endswith("/edits"):
                return {"id": "EDIT"}
            if url.endswith("/details"):
                return {"defaultLanguage": "en-GB"}
            return None

        with (
            patch.dict(
                "os.environ",
                {"GOOGLE_PLAY_SERVICE_ACCOUNT_JSON": json.dumps(account), "PRERELEASE": "false"},
            ),
            patch.object(distribute, "jwt", return_value="JWT"),
            patch.object(distribute, "request", side_effect=request) as sent,
        ):
            distribute.play(tag, "Notes.", "96")
        return [call.args[3]["track"] for call in sent.call_args_list if call.args[0] == "PUT"]

    def test_pre_releases_go_to_testing(self):
        self.assertEqual(self.tracks("v1.2.0-rc.7"), ["alpha", "beta"])

    def test_stable_releases_also_go_to_production(self):
        self.assertEqual(self.tracks("v1.2.0"), ["alpha", "beta", "production"])


class FakeAppStoreConnect:
    """Answers the reads with canned data and records every write."""

    def __init__(self, reads: dict[str, list]) -> None:
        self.reads = reads
        self.writes: list[tuple[str, str, object]] = []

    def data(self, path: str) -> list:
        return next((value for prefix, value in self.reads.items() if path.startswith(prefix)), [])

    def call(self, method: str, path: str, body: object = None) -> dict:
        self.writes.append((method, path, body))
        return {"data": {"id": "NEW"}}


@patch.dict("os.environ", {
    "PRERELEASE": "false",
    "APPLE_API_KEY": "ID",
    "APPLE_API_ISSUER": "ISSUER",
    "APPLE_API_KEY_P8": "KEY",
})
class AppleDistributionTests(unittest.TestCase):
    def setUp(self):
        self.api = FakeAppStoreConnect({
            "/apps?": [{"id": "APP", "attributes": {"primaryLocale": "en-GB"}}],
            "/builds?": [{"id": "BUILD", "attributes": {"processingState": "VALID"}}],
            "/apps/APP/betaGroups": [{"id": "GROUP", "attributes": {"isInternalGroup": False}}],
        })
        self.enterContext(patch.object(distribute, "AppStoreConnect", return_value=self.api))

    def test_app_review_does_not_depend_on_testflight_group_access(self):
        distribute.apple("app-store", "v1.2.1", "Notes.", "98")
        paths = [path for _, path, _ in self.api.writes]
        self.assertFalse(any("beta" in path for path in paths))
        self.assertEqual(paths[-1], "/reviewSubmissions/NEW")
        self.assertTrue(self.api.writes[-1][2]["data"]["attributes"]["submitted"])

    def test_app_review_skips_prereleases(self):
        distribute.apple("app-store", TAG, "Notes.", "97")
        with patch.dict("os.environ", {"PRERELEASE": "true"}):
            distribute.apple("app-store", "v1.2.1", "Notes.", "98")
        self.assertEqual(self.api.writes, [])

    def test_testflight_only_assigns_groups_and_requests_beta_review(self):
        distribute.apple("testflight", "v1.2.1", "Notes.", "98")
        self.assertIn((
            "POST",
            "/builds/BUILD/relationships/betaGroups",
            {"data": [{"type": "betaGroups", "id": "GROUP"}]},
        ), self.api.writes)
        self.assertEqual(self.api.writes[-1][1], "/betaAppReviewSubmissions")
        self.assertFalse(any("appStoreVersions" in path for _, path, _ in self.api.writes))


class AppStoreSubmissionTests(unittest.TestCase):
    BUILD = {"type": "builds", "id": "BUILD"}

    def test_creates_and_submits_a_new_version(self):
        api = FakeAppStoreConnect(
            {"/appStoreVersions/NEW/appStoreVersionLocalizations": [{"id": "LOC"}]}
        )
        distribute.submit_to_app_store(api, "APP", "1.3.0", self.BUILD, "What's new.")
        writes = [(method, path) for method, path, _ in api.writes]
        self.assertEqual(
            writes,
            [
                ("POST", "/appStoreVersions"),
                ("PATCH", "/appStoreVersions/NEW/relationships/build"),
                ("PATCH", "/appStoreVersionLocalizations/LOC"),
                ("POST", "/reviewSubmissions"),
                ("POST", "/reviewSubmissionItems"),
                ("PATCH", "/reviewSubmissions/NEW"),
            ],
        )
        created = api.writes[0][2]["data"]["attributes"]
        self.assertEqual(created["versionString"], "1.3.0")
        self.assertEqual(created["releaseType"], "AFTER_APPROVAL")
        self.assertEqual(api.writes[2][2]["data"]["attributes"], {"whatsNew": "What's new."})
        self.assertEqual(api.writes[-1][2]["data"]["attributes"], {"submitted": True})

    def test_leaves_a_version_already_in_review(self):
        version = {"id": "V", "attributes": {"appVersionState": "WAITING_FOR_REVIEW"}}
        api = FakeAppStoreConnect({"/apps/APP/appStoreVersions": [version]})
        distribute.submit_to_app_store(api, "APP", "1.2.0", self.BUILD, "What's new.")
        self.assertEqual(api.writes, [])

    def test_resumes_the_draft_a_failed_run_left_the_version_in(self):
        version = {"id": "V", "attributes": {"appVersionState": "READY_FOR_REVIEW"}}
        item = {
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": "V"}}}
        }
        api = FakeAppStoreConnect(
            {
                "/apps/APP/appStoreVersions": [version],
                "/reviewSubmissions?": [
                    {"id": "DRAFT", "attributes": {"state": "READY_FOR_REVIEW"}}
                ],
                "/reviewSubmissions/DRAFT/items": [item],
            }
        )
        distribute.submit_to_app_store(api, "APP", "1.2.1", self.BUILD, "What's new.")
        writes = [(method, path) for method, path, _ in api.writes]
        self.assertEqual(
            writes,
            [
                ("PATCH", "/appStoreVersions/V"),
                ("PATCH", "/appStoreVersions/V/relationships/build"),
                ("PATCH", "/reviewSubmissions/DRAFT"),
            ],
        )

    def test_leaves_other_drafts_alone(self):
        version = {"id": "V", "attributes": {"appVersionState": "PREPARE_FOR_SUBMISSION"}}
        event = {"relationships": {"appEvent": {"data": {"type": "appEvents", "id": "E"}}}}
        api = FakeAppStoreConnect(
            {
                "/apps/APP/appStoreVersions": [version],
                "/reviewSubmissions?": [
                    {"id": "OTHER", "attributes": {"state": "READY_FOR_REVIEW"}}
                ],
                "/reviewSubmissions/OTHER/items": [event],
            }
        )
        distribute.submit_to_app_store(api, "APP", "1.2.1", self.BUILD, "What's new.")
        writes = [(method, path) for method, path, _ in api.writes]
        self.assertEqual(
            writes[-3:],
            [
                ("POST", "/reviewSubmissions"),
                ("POST", "/reviewSubmissionItems"),
                ("PATCH", "/reviewSubmissions/NEW"),
            ],
        )

    def test_resubmits_a_rejected_version_from_its_submission(self):
        version = {"id": "V", "attributes": {"appVersionState": "REJECTED"}}
        item = {
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": "V"}}}
        }
        api = FakeAppStoreConnect(
            {
                "/apps/APP/appStoreVersions": [version],
                "/reviewSubmissions?": [
                    {"id": "SUB", "attributes": {"state": "UNRESOLVED_ISSUES"}}
                ],
                "/reviewSubmissions/SUB/items": [item],
            }
        )
        distribute.submit_to_app_store(api, "APP", "1.2.1", self.BUILD, "What's new.")
        self.assertEqual(api.writes[-1][:2], ("PATCH", "/reviewSubmissions/SUB"))
        self.assertNotIn(("POST", "/reviewSubmissionItems"), [w[:2] for w in api.writes])

    def test_reuses_an_empty_draft_a_failed_run_left(self):
        version = {"id": "V", "attributes": {"appVersionState": "PREPARE_FOR_SUBMISSION"}}
        api = FakeAppStoreConnect(
            {
                "/apps/APP/appStoreVersions": [version],
                "/reviewSubmissions?": [
                    {"id": "EMPTY", "attributes": {"state": "READY_FOR_REVIEW"}}
                ],
            }
        )
        distribute.submit_to_app_store(api, "APP", "1.2.1", self.BUILD, "What's new.")
        writes = [(method, path) for method, path, _ in api.writes]
        self.assertEqual(
            writes[-2:], [("POST", "/reviewSubmissionItems"), ("PATCH", "/reviewSubmissions/EMPTY")]
        )

    def test_refuses_a_draft_that_also_holds_other_items(self):
        version = {"id": "V", "attributes": {"appVersionState": "READY_FOR_REVIEW"}}
        mine = {
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": "V"}}}
        }
        event = {"relationships": {"appEvent": {"data": {"type": "appEvents", "id": "E"}}}}
        api = FakeAppStoreConnect(
            {
                "/apps/APP/appStoreVersions": [version],
                "/reviewSubmissions?": [
                    {"id": "MIXED", "attributes": {"state": "READY_FOR_REVIEW"}}
                ],
                "/reviewSubmissions/MIXED/items": [mine, event],
            }
        )
        with self.assertRaises(RuntimeError):
            distribute.submit_to_app_store(api, "APP", "1.2.1", self.BUILD, "What's new.")
        self.assertNotIn("/reviewSubmissions/MIXED", [path for _, path, _ in api.writes])


class DerSignatureTests(unittest.TestCase):
    def test_pads_short_and_strips_sign_bytes(self):
        r = b"\x00" + b"\x80" + b"\x01" * 31
        s = b"\x7f" * 31
        der = bytes([0x30, 2 + len(r) + 2 + len(s), 0x02, len(r)]) + r + bytes([0x02, len(s)]) + s
        self.assertEqual(
            distribute.der_signature_to_raw(der),
            b"\x80" + b"\x01" * 31 + b"\x00" + b"\x7f" * 31,
        )


class JwtTests(unittest.TestCase):
    def verify(self, algorithm: str, keygen: list[str], to_der) -> None:
        with tempfile.TemporaryDirectory() as directory:
            key = Path(directory, "key.pem")
            public = Path(directory, "public.pem")
            signature = Path(directory, "signature")
            _openssl("genpkey", *keygen, "-out", str(key))
            _openssl("pkey", "-in", str(key), "-pubout", "-out", str(public))

            token = distribute.jwt(algorithm, {"kid": "KEYID"}, {"aud": "store"}, key.read_text())
            header, claims, raw = token.split(".")

            self.assertEqual(json.loads(_decode(header)), {"alg": algorithm, "kid": "KEYID"})
            self.assertEqual(json.loads(_decode(claims)), {"aud": "store"})
            signature.write_bytes(to_der(_decode(raw)))
            subprocess.run(
                ["openssl", "dgst", "-sha256", "-verify", str(public), "-signature", str(signature)],
                input=f"{header}.{claims}".encode(),
                check=True,
                capture_output=True,
            )

    def test_es256_verifies(self):
        self.verify("ES256", ["-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256"], _raw_to_der)

    def test_rs256_verifies(self):
        self.verify("RS256", ["-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"], lambda raw: raw)


if __name__ == "__main__":
    unittest.main()
