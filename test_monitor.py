import unittest
from datetime import datetime,timezone
from monitor import check, discover, render, site_url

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

    def test_render_escapes_text(self):
        row=check("EdwinleC","a",lambda _:(200,12)); row["title"]="<script>test</script>"
        page,data=render("EdwinleC",[row],datetime.now(timezone.utc))
        self.assertIn("&lt;script&gt;",page)
        self.assertIn("HTTP 200",page)
        self.assertEqual(len(data["sites"]),1)

if __name__=="__main__":
    unittest.main()
