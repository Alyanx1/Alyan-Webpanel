#!/usr/bin/env python3
"""
Alyan Webpanel — Ultra-Fast Pure-Python Offline GeoIP Country Engine (core/geo_db.py)
Loads bundled core/geoip.bin.gz into sorted in-memory bisect tables (<0.05ms lookup, zero C deps).
"""
from __future__ import annotations

import array
import bisect
import gzip
import ipaddress
import os
import struct
import threading
from pathlib import Path

_LOAD_LOCK = threading.Lock()
_LOADED = False
_V4_STARTS = array.array("I")
_V4_ENDS = array.array("I")
_V4_CCS = b""
_V6_STARTS: list[bytes] = []
_V6_ENDS: list[bytes] = []
_V6_CCS = b""

CF_NETWORKS = (
    ipaddress.ip_network("173.245.48.0/20"),
    ipaddress.ip_network("103.21.244.0/22"),
    ipaddress.ip_network("103.22.200.0/22"),
    ipaddress.ip_network("103.31.4.0/22"),
    ipaddress.ip_network("141.101.64.0/18"),
    ipaddress.ip_network("108.162.192.0/18"),
    ipaddress.ip_network("190.93.240.0/20"),
    ipaddress.ip_network("188.114.96.0/20"),
    ipaddress.ip_network("197.234.240.0/22"),
    ipaddress.ip_network("198.41.128.0/17"),
    ipaddress.ip_network("162.158.0.0/15"),
    ipaddress.ip_network("104.16.0.0/13"),
    ipaddress.ip_network("104.24.0.0/14"),
    ipaddress.ip_network("172.64.0.0/13"),
    ipaddress.ip_network("131.0.72.0/22"),
    ipaddress.ip_network("2400:cb00::/32"),
    ipaddress.ip_network("2606:4700::/32"),
    ipaddress.ip_network("2803:f800::/32"),
    ipaddress.ip_network("2405:b500::/32"),
    ipaddress.ip_network("2405:8100::/32"),
    ipaddress.ip_network("2a06:98c0::/29"),
    ipaddress.ip_network("2c0f:f248::/32"),
)

COUNTRY_NAMES: dict[str, str] = {
    "AD": "Andorra", "AE": "United Arab Emirates", "AF": "Afghanistan", "AG": "Antigua and Barbuda",
    "AI": "Anguilla", "AL": "Albania", "AM": "Armenia", "AO": "Angola", "AQ": "Antarctica",
    "AR": "Argentina", "AS": "American Samoa", "AT": "Austria", "AU": "Australia", "AW": "Aruba",
    "AX": "Aland Islands", "AZ": "Azerbaijan", "BA": "Bosnia and Herzegovina", "BB": "Barbados",
    "BD": "Bangladesh", "BE": "Belgium", "BF": "Burkina Faso", "BG": "Bulgaria", "BH": "Bahrain",
    "BI": "Burundi", "BJ": "Benin", "BL": "Saint Barthelemy", "BM": "Bermuda", "BN": "Brunei",
    "BO": "Bolivia", "BQ": "Bonaire", "BR": "Brazil", "BS": "Bahamas", "BT": "Bhutan",
    "BV": "Bouvet Island", "BW": "Botswana", "BY": "Belarus", "BZ": "Belize", "CA": "Canada",
    "CC": "Cocos Islands", "CD": "DR Congo", "CF": "Central African Republic", "CG": "Congo",
    "CH": "Switzerland", "CI": "Ivory Coast", "CK": "Cook Islands", "CL": "Chile", "CM": "Cameroon",
    "CN": "China", "CO": "Colombia", "CR": "Costa Rica", "CU": "Cuba", "CV": "Cabo Verde",
    "CW": "Curacao", "CX": "Christmas Island", "CY": "Cyprus", "CZ": "Czechia", "DE": "Germany",
    "DJ": "Djibouti", "DK": "Denmark", "DM": "Dominica", "DO": "Dominican Republic", "DZ": "Algeria",
    "EC": "Ecuador", "EE": "Estonia", "EG": "Egypt", "EH": "Western Sahara", "ER": "Eritrea",
    "ES": "Spain", "ET": "Ethiopia", "FI": "Finland", "FJ": "Fiji", "FK": "Falkland Islands",
    "FM": "Micronesia", "FO": "Faroe Islands", "FR": "France", "GA": "Gabon", "GB": "United Kingdom",
    "GD": "Grenada", "GE": "Georgia", "GF": "French Guiana", "GG": "Guernsey", "GH": "Ghana",
    "GI": "Gibraltar", "GL": "Greenland", "GM": "Gambia", "GN": "Guinea", "GP": "Guadeloupe",
    "GQ": "Equatorial Guinea", "GR": "Greece", "GS": "South Georgia", "GT": "Guatemala", "GU": "Guam",
    "GW": "Guinea-Bissau", "GY": "Guyana", "HK": "Hong Kong", "HM": "Heard Island", "HN": "Honduras",
    "HR": "Croatia", "HT": "Haiti", "HU": "Hungary", "ID": "Indonesia", "IE": "Ireland",
    "IL": "Israel", "IM": "Isle of Man", "IN": "India", "IO": "British Indian Ocean Territory",
    "IQ": "Iraq", "IR": "Iran", "IS": "Iceland", "IT": "Italy", "JE": "Jersey", "JM": "Jamaica",
    "JO": "Jordan", "JP": "Japan", "KE": "Kenya", "KG": "Kyrgyzstan", "KH": "Cambodia",
    "KI": "Kiribati", "KM": "Comoros", "KN": "Saint Kitts and Nevis", "KP": "North Korea",
    "KR": "South Korea", "KW": "Kuwait", "KY": "Cayman Islands", "KZ": "Kazakhstan", "LA": "Laos",
    "LB": "Lebanon", "LC": "Saint Lucia", "LI": "Liechtenstein", "LK": "Sri Lanka", "LR": "Liberia",
    "LS": "Lesotho", "LT": "Lithuania", "LU": "Luxembourg", "LV": "Latvia", "LY": "Libya",
    "MA": "Morocco", "MC": "Monaco", "MD": "Moldova", "ME": "Montenegro", "MF": "Saint Martin",
    "MG": "Madagascar", "MH": "Marshall Islands", "MK": "North Macedonia", "ML": "Mali",
    "MM": "Myanmar", "MN": "Mongolia", "MO": "Macao", "MP": "Northern Mariana Islands",
    "MQ": "Martinique", "MR": "Mauritania", "MS": "Montserrat", "MT": "Malta", "MU": "Mauritius",
    "MV": "Maldives", "MW": "Malawi", "MX": "Mexico", "MY": "Malaysia", "MZ": "Mozambique",
    "NA": "Namibia", "NC": "New Caledonia", "NE": "Niger", "NF": "Norfolk Island", "NG": "Nigeria",
    "NI": "Nicaragua", "NL": "Netherlands", "NO": "Norway", "NP": "Nepal", "NR": "Nauru",
    "NU": "Niue", "NZ": "New Zealand", "OM": "Oman", "PA": "Panama", "PE": "Peru",
    "PF": "French Polynesia", "PG": "Papua New Guinea", "PH": "Philippines", "PK": "Pakistan",
    "PL": "Poland", "PM": "Saint Pierre and Miquelon", "PN": "Pitcairn", "PR": "Puerto Rico",
    "PS": "Palestine", "PT": "Portugal", "PW": "Palau", "PY": "Paraguay", "QA": "Qatar",
    "RE": "Reunion", "RO": "Romania", "RS": "Serbia", "RU": "Russia", "RW": "Rwanda",
    "SA": "Saudi Arabia", "SB": "Solomon Islands", "SC": "Seychelles", "SD": "Sudan",
    "SE": "Sweden", "SG": "Singapore", "SH": "Saint Helena", "SI": "Slovenia", "SJ": "Svalbard",
    "SK": "Slovakia", "SL": "Sierra Leone", "SM": "San Marino", "SN": "Senegal", "SO": "Somalia",
    "SR": "Suriname", "SS": "South Sudan", "ST": "Sao Tome and Principe", "SV": "El Salvador",
    "SX": "Sint Maarten", "SY": "Syria", "SZ": "Eswatini", "TC": "Turks and Caicos",
    "TD": "Chad", "TF": "French Southern Territories", "TG": "Togo", "TH": "Thailand",
    "TJ": "Tajikistan", "TK": "Tokelau", "TL": "Timor-Leste", "TM": "Turkmenistan",
    "TN": "Tunisia", "TO": "Tonga", "TR": "Turkey", "TT": "Trinidad and Tobago", "TV": "Tuvalu",
    "TW": "Taiwan", "TZ": "Tanzania", "UA": "Ukraine", "UG": "Uganda", "UM": "US Minor Outlying Islands",
    "US": "United States", "UY": "Uruguay", "UZ": "Uzbekistan", "VA": "Vatican City",
    "VC": "Saint Vincent and the Grenadines", "VE": "Venezuela", "VG": "British Virgin Islands",
    "VI": "US Virgin Islands", "VN": "Vietnam", "VU": "Vanuatu", "WF": "Wallis and Futuna",
    "WS": "Samoa", "XK": "Kosovo", "YE": "Yemen", "YT": "Mayotte", "ZA": "South Africa",
    "ZM": "Zambia", "ZW": "Zimbabwe",
}


def country_flag(cc: str) -> str:
    c = (cc or "").strip().upper()
    if len(c) == 2 and c.isalpha():
        return chr(127397 + ord(c[0])) + chr(127397 + ord(c[1]))
    return "🌐"


def country_name(cc: str) -> str:
    c = (cc or "").strip().upper()
    return COUNTRY_NAMES.get(c, c or "Unknown")


def normalize_ip(raw: str) -> str | None:
    s = (raw or "").strip().strip("[]")
    if not s:
        return None
    if s.lower().startswith("::ffff:"):
        s = s[7:]
    if "%" in s:
        s = s.split("%", 1)[0]
    try:
        return str(ipaddress.ip_address(s))
    except ValueError:
        return None


def is_trusted_cdn_ip(ip_str: str) -> bool:
    norm = normalize_ip(ip_str)
    if not norm:
        return True
    try:
        addr = ipaddress.ip_address(norm)
        if addr.is_loopback or addr.is_private or addr.is_link_local or addr.is_multicast or addr.is_unspecified:
            return True
        if any(addr in net for net in CF_NETWORKS):
            return True
        if isinstance(addr, ipaddress.IPv4Address):
            s = str(addr)
            if s.startswith(("143.204.", "52.84.", "54.192.", "54.230.", "54.239.", "54.240.", "13.32.", "13.33.", "13.35.", "13.224.", "13.225.", "13.226.", "13.227.", "13.249.", "18.64.", "18.65.", "18.66.", "18.67.", "18.154.", "18.155.", "18.160.", "18.161.", "18.164.", "18.165.", "64.252.", "65.8.", "65.9.", "70.132.", "99.84.", "99.86.", "108.138.", "108.156.", "108.157.", "108.158.", "108.159.", "204.246.", "205.251.")):
                return True
        return False
    except Exception:
        return True


def _find_db_file() -> Path | None:
    install_dir = Path(os.environ.get("ALYAN_INSTALL_DIR", "/opt/alyan"))
    candidates = [
        Path(__file__).resolve().parent / "geoip.bin.gz",
        install_dir / "core" / "geoip.bin.gz",
        install_dir / "runtime" / "geoip.bin.gz",
        Path("/opt/alyan/core/geoip.bin.gz"),
        Path("/opt/alyan/runtime/geoip.bin.gz"),
    ]
    for c in candidates:
        if c.exists():
            return c
    return None


def _ensure_loaded() -> bool:
    global _LOADED, _V4_STARTS, _V4_ENDS, _V4_CCS, _V6_STARTS, _V6_ENDS, _V6_CCS
    if _LOADED:
        return True
    with _LOAD_LOCK:
        if _LOADED:
            return True
        db_file = _find_db_file()
        if not db_file:
            return False
        try:
            with gzip.open(db_file, "rb") as gz:
                raw = gz.read()
            if len(raw) < 12 or raw[:4] != b"AGIO":
                return False
            n4, n6 = struct.unpack("!II", raw[4:12])
            pos = 12
            v4_s = array.array("I")
            v4_e = array.array("I")
            v4_cc = bytearray(n4 * 2)
            for i in range(n4):
                s, e = struct.unpack_from("!II", raw, pos)
                v4_s.append(s)
                v4_e.append(e)
                v4_cc[i * 2 : i * 2 + 2] = raw[pos + 8 : pos + 10]
                pos += 10
            v6_s: list[bytes] = []
            v6_e: list[bytes] = []
            v6_cc = bytearray(n6 * 2)
            for i in range(n6):
                v6_s.append(raw[pos : pos + 16])
                v6_e.append(raw[pos + 16 : pos + 32])
                v6_cc[i * 2 : i * 2 + 2] = raw[pos + 32 : pos + 34]
                pos += 34
            _V4_STARTS = v4_s
            _V4_ENDS = v4_e
            _V4_CCS = bytes(v4_cc)
            _V6_STARTS = v6_s
            _V6_ENDS = v6_e
            _V6_CCS = bytes(v6_cc)
            _LOADED = True
            return True
        except Exception:
            return False


def lookup_cc(ip_str: str) -> str:
    norm = normalize_ip(ip_str)
    if not norm:
        return ""
    try:
        addr = ipaddress.ip_address(norm)
        if addr.is_loopback or addr.is_private or addr.is_link_local or addr.is_multicast or addr.is_unspecified:
            return "LOCAL"
    except ValueError:
        return ""
    if not _ensure_loaded():
        return ""
    try:
        if isinstance(addr, ipaddress.IPv4Address):
            val = int(addr)
            idx = bisect.bisect_right(_V4_STARTS, val) - 1
            if idx >= 0 and val <= _V4_ENDS[idx]:
                return _V4_CCS[idx * 2 : idx * 2 + 2].decode("ascii", errors="ignore")
        else:
            packed = addr.packed
            idx = bisect.bisect_right(_V6_STARTS, packed) - 1
            if idx >= 0 and packed <= _V6_ENDS[idx]:
                return _V6_CCS[idx * 2 : idx * 2 + 2].decode("ascii", errors="ignore")
    except Exception:
        return ""
    return ""


def country_info(ip_str: str) -> dict[str, str]:
    cc = lookup_cc(ip_str)
    if cc == "LOCAL":
        return {"cc": "", "flag": "🏠", "country": "Local Network"}
    if not cc or cc not in COUNTRY_NAMES:
        return {"cc": cc, "flag": country_flag(cc), "country": country_name(cc) if cc else "Unknown"}
    return {"cc": cc, "flag": country_flag(cc), "country": COUNTRY_NAMES[cc]}


def all_countries_list() -> list[dict[str, str]]:
    out = [{"cc": cc, "name": name, "flag": country_flag(cc)} for cc, name in COUNTRY_NAMES.items()]
    out.sort(key=lambda x: x["name"])
    return out
