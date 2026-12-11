import unittest
from io import BytesIO
from urllib.error import HTTPError
from datetime import date,datetime,timezone
from monitor import check, discover, metadata, read_visits, render, site_url

class MonitorTests(unittest.TestCase):
    def test_discovery_filters_and_finds_new_site(self):
        def get(owner,page,token):
            row=lambda name,private=False,on=True,account=owner:dict(
                name=name,private=private,has_pages=on,owner={"login":account})
            return [row("old")]+[row("off",on=False)]*99 if page==1 else [
                row("new"),row("secret",private=True),row("elsewhere",account="foreign")]
        self.assertEqual(discover("EdwinleC",get=get),["new","old"])

    def test_api_error_is_not_an_empty_snapshot(self):
        with self.assertRaises(ValueError):
            discover("EdwinleC",get=lambda *a:{"message":"rate-limited"})

    def test_root_and_project_urls(self):
        self.assertEqual(site_url("EdwinleC","EdwinleC.github.io"),"https://edwinlec.github.io/")
        self.assertTrue(site_url("EdwinleC","Mouse_Sens_Calculator").endswith("/Mouse_Sens_Calculator/"))

    def test_retries_and_redirects(self):
        calls=iter([(503,None),(200,20)])
        self.assertEqual(check("EdwinleC","a",lambda _:next(calls),lambda _:None)["state"],"up")
        self.assertEqual(check("EdwinleC","a",lambda _:(404,None),lambda _:None)["state"],"unreachable")
        self.assertEqual(check("EdwinleC","a",lambda _:(301,None),lambda _:None)["state"],"redirect")

    def test_metadata_push_date_and_unconnected_visits(self):
        info={"description":"Demo","pushed_at":"2026-12-10T23:00:00Z"}
        d=metadata("example",info)
        self.assertEqual(d["description"],"Demo")
        self.assertEqual(d["code_updated"],"11 Dec 2026")
        self.assertIsNone(d["visits"])
        self.assertIsNone(metadata("example",{"pushed_at":"bad"})["code_updated"])

    def test_visitor_count_parses_expected_provider_response(self):
        def ok(req,timeout):
            self.assertTrue(req.full_url.endswith("/counter/%2Fedwin-portfolio.json?start=2026-12-11&end=2026-12-12"))
            return BytesIO(b'{"count":"1,234"}')
        def empty(req,timeout):
            raise HTTPError(req.full_url,404,"Not found",{},BytesIO(b'{"count":"0"}'))
        def broken(req,timeout):
            return BytesIO(b"not JSON")
        self.assertEqual(read_visits("edwin-portfolio",ok,date(2026,12,11)),1234)
        self.assertIsNone(read_visits("edwin-portfolio",empty))
        self.assertEqual(read_visits("edwin-portfolio",lambda *a,**k:BytesIO(b'{"count":"0"}')),0)
        self.assertIsNone(read_visits("edwin-portfolio",broken))
        self.assertIsNone(read_visits("not-instrumented",self.fail))

    def test_render_distinguishes_missing_data_and_verified_zero(self):
        rows=[check("EdwinleC",repo,lambda _:(200,12)) for repo in ("pages-status","edwin-portfolio")]
        rows[1]["visits"]=0
        page,data=render("EdwinleC",rows,datetime.now(timezone.utc))
        self.assertIn('data-counter-repo="pages-status">Unavailable',page)
        self.assertIn('data-counter-repo="edwin-portfolio" title="Last published count">0',page)
        self.assertIsNone(data["sites"][0]["visits"])
        self.assertIn('{start:"2026-12-11",end:tomorrow}',page)

    def test_render_escapes_text(self):
        row=check("EdwinleC","a",lambda _:(200,12)); row["title"]="<script>test</script>"
        page,data=render("EdwinleC",[row],datetime.now(timezone.utc))
        self.assertIn("&lt;script&gt;",page)
        self.assertIn("HTTP 200",page)
        self.assertIn("Not connected",page)
        self.assertIn("https://github.com/EdwinleC/a",page)
        self.assertEqual(len(data["sites"]),1)

if __name__=="__main__":
    unittest.main()
