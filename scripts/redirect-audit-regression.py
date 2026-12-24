#!/usr/bin/env python3
"""Regression tests for redirect classification and 429 handling."""
import unittest
from redirect_audit_utils import redirect_diagnostics, is_broken

class RedirectAuditRegression(unittest.TestCase):
    def test_429_is_rate_limited_not_broken(self):
        self.assertFalse(is_broken(429))

    def test_permanent_http_failure_is_broken(self):
        self.assertTrue(is_broken(404))
        self.assertTrue(is_broken(503))

    def test_redirect_chain_and_cross_host_are_recorded(self):
        hops = [
            {"status": 301, "from": "https://wa.me/123", "to": "https://api.whatsapp.com/send/123"},
            {"status": 302, "from": "https://api.whatsapp.com/send/123", "to": "https://www.whatsapp.com/send/123"},
        ]
        result = redirect_diagnostics("https://wa.me/123", "https://www.whatsapp.com/send/123", hops)
        self.assertEqual(result["redirect_count"], 2)
        self.assertEqual(result["redirect_chain"], hops)
        self.assertTrue(result["cross_host_redirect"])
        self.assertFalse(result["https_downgrade"])
        self.assertFalse(result["redirect_loop"])

    def test_https_to_http_downgrade_is_flagged(self):
        hops = [{"status": 302, "from": "https://example.test/a", "to": "http://example.test/b"}]
        result = redirect_diagnostics("https://example.test/a", "http://example.test/b", hops)
        self.assertTrue(result["https_downgrade"])

    def test_redirect_loop_is_flagged_and_fails_link_classification(self):
        hops = [
            {"status": 301, "from": "https://loop.test/a", "to": "https://loop.test/b"},
            {"status": 302, "from": "https://loop.test/b", "to": "https://loop.test/a"},
        ]
        result = redirect_diagnostics("https://loop.test/a", "https://loop.test/a", hops)
        self.assertTrue(result["redirect_loop"])
        self.assertTrue(is_broken(302, result["redirect_loop"]))

if __name__ == "__main__":
    unittest.main()
