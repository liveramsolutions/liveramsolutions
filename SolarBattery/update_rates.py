import json
import sys
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser

RBA_URL = 'https://www.rba.gov.au/statistics/cash-rate/'
SHARE_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/STW.AX?range=1y&interval=1mo'
HEADERS = {'User-Agent': 'Mozilla/5.0 (compatible; solar-tracker-rates/1.0)'}


def fetch(url):
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode('utf-8', 'replace')


class RowParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        elif tag == 'td' and self.row is not None:
            self.cell = ''

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data

    def handle_endtag(self, tag):
        if tag == 'td' and self.cell is not None and self.row is not None:
            self.row.append(self.cell.strip())
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def parse_cash_rate(html):
    parser = RowParser()
    parser.feed(html)
    for row in parser.rows:
        if len(row) >= 3:
            try:
                value = float(row[2])
            except ValueError:
                continue
            if 0 < value < 20:
                return value / 100
    return None


def parse_share_rate(text):
    data = json.loads(text)
    prices = data['chart']['result'][0]['indicators']['adjclose'][0]['adjclose']
    prices = [p for p in prices if p is not None]
    if len(prices) < 2:
        return None
    return (prices[-1] - prices[0]) / prices[0]


def load(path):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def main(path):
    data = load(path)
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')

    try:
        cash = parse_cash_rate(fetch(RBA_URL))
        if cash is not None:
            data['cash'] = {'rate': round(cash, 4), 'asOf': today}
        else:
            print('RBA: no cash rate found, keeping previous value')
    except Exception as e:
        print('RBA fetch failed, keeping previous value:', e)

    try:
        share = parse_share_rate(fetch(SHARE_URL))
        if share is not None:
            data['share'] = {'rate': round(share, 4), 'asOf': today}
        else:
            print('Shares: not enough price data, keeping previous value')
    except Exception as e:
        print('Share fetch failed, keeping previous value:', e)

    with open(path, 'w') as f:
        json.dump(data, f, indent=2)
        f.write('\n')
    print(json.dumps(data))


if __name__ == '__main__':
    main(sys.argv[1])
