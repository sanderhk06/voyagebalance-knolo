"""Integration test for the custom JSON workflow and independent checker."""
import json,shutil,subprocess,tempfile,unittest
from pathlib import Path
from check_custom import check
from check_certificate import ROOT
class CustomReviewTests(unittest.TestCase):
    def test_receipt_bound_custom_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/'new';source=ROOT/'fixtures/review-example.json'
            subprocess.run(['node',str(ROOT/'scripts/verify-pack.mjs'),str(out),str(source)],check=True,capture_output=True,text=True)
            self.assertEqual(check(source,out),'infeasible-cut-confirmed')
            # Whitespace-only change still changes exact input digest.
            mutated=Path(tmp)/'changed.json';mutated.write_bytes(source.read_bytes()+b'\n')
            with self.assertRaises(ValueError):check(mutated,out)
            # If attacker edits only mathematical certificate, independently detect it.
            report=out/'custom-report.json';original=report.read_bytes()
            r=json.loads(original);r['result']['proof']['deficitKg']='0';report.write_text(json.dumps(r))
            with self.assertRaises(ValueError):check(source,out)
            report.write_bytes(original)
            # Existing output destination must not be overwritten.
            again=subprocess.run(['node',str(ROOT/'scripts/verify-pack.mjs'),str(out),str(source)],capture_output=True,text=True)
            self.assertNotEqual(again.returncode,0)
            self.assertEqual(report.read_bytes(),original)
            # Change only a cryptographically checked receipt field, rehash the bundle
            # in the report, leave query and pack identifiers alone. Official replay
            # must still reject it rather than trusting supplied hashes.
            import hashlib
            receipt=out/'network.receipt.json';receipt_original=receipt.read_bytes()
            forged=json.loads(receipt_original);forged['receipt']['queryResult']['resultRoot']='sha256-'+'0'*64
            receipt.write_text(json.dumps(forged))
            r=json.loads(original);r['rules'][-1]['sha256']=hashlib.sha256(receipt.read_bytes()).hexdigest()
            report.write_text(json.dumps(r))
            with self.assertRaises(ValueError):check(source,out)
            receipt.write_bytes(receipt_original);report.write_bytes(original)
            self.assertEqual(check(source,out),'infeasible-cut-confirmed')

    def test_private_input_marker_not_copied_to_rule_queries_or_receipts(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/'new';source=Path(tmp)/'private-synthetic.json'
            x=json.loads((ROOT/'fixtures/review-example.json').read_text())
            marker='SYNTHETIC_DO_NOT_COPY_MARKER_46837';x['offlineReviewNote']=marker
            source.write_text(json.dumps(x))
            subprocess.run(['node',str(ROOT/'scripts/verify-pack.mjs'),str(out),str(source)],check=True,capture_output=True,text=True)
            self.assertEqual(check(source,out),'infeasible-cut-confirmed')
            for path in out.iterdir():
                if path.is_file():self.assertNotIn(marker.encode(),path.read_bytes(),path.name)
if __name__=='__main__':unittest.main()
