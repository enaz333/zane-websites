from email.message import Message
import unittest

from scripts.check_public_edge import APEX, HSTS, QUERY, check_response


class EdgeContractTests(unittest.TestCase):
    def test_exact_first_hop_and_no_hsts_on_www(self):
        target = "https://" + APEX + "/PhotoNotes" + QUERY
        url = "https://www." + APEX + "/PhotoNotes" + QUERY
        headers = Message()
        headers["Location"] = target
        check_response(url, 302, headers, 302, target)
        for wrong in (target.split("?")[0], url, target.replace("%2F", "/")):
            headers.replace_header("Location", wrong)
            with self.assertRaisesRegex(ValueError, "Location"):
                check_response(url, 302, headers, 302, target)
        headers.replace_header("Location", target)
        headers["Strict-Transport-Security"] = HSTS
        with self.assertRaisesRegex(ValueError, "HSTS"):
            check_response(url, 302, headers, 302, target)

    def test_single_exact_header_on_https_apex_including_errors(self):
        url = "https://" + APEX + "/PhotoNotes/missing"
        headers = Message()
        for value in (None, "max-age=300; includeSubDomains", "max-age=300; preload"):
            if value:
                headers["Strict-Transport-Security"] = value
            with self.assertRaisesRegex(ValueError, "HSTS"):
                check_response(url, 404, headers, 404, None)
            del headers["Strict-Transport-Security"]
        headers["Strict-Transport-Security"] = HSTS
        check_response(url, 404, headers, 404, None)
        headers["Strict-Transport-Security"] = HSTS
        with self.assertRaisesRegex(ValueError, "HSTS"):
            check_response(url, 404, headers, 404, None)
