// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract NusantaraLandLedger {
    address public consortiumAdmin;

    bytes32 public constant BPN_ROLE   = keccak256("BPN_ROLE");
    bytes32 public constant PPAT_ROLE  = keccak256("PPAT_ROLE");
    bytes32 public constant COURT_ROLE = keccak256("COURT_ROLE");
    bytes32 public constant BANK_ROLE  = keccak256("BANK_ROLE");

    mapping(bytes32 => mapping(address => bool)) public roles;

    struct Point {
        int256 lat; // koordinat dikali 10^6 (contoh: -6.250000 menjadi -6250000)
        int256 lng; // koordinat dikali 10^6 (contoh: 106.610000 menjadi 106610000)
    }

    struct BoundingBox {
        int256 minLat;
        int256 maxLat;
        int256 minLng;
        int256 maxLng;
    }

    struct LandCertificate {
        string nib;
        string ownerName;
        bytes32 pdfHash;        // SHA-256 dokumen PDF off-chain
        BoundingBox area;       // AABB otomatis dari poligon (optimasi pre-check)
        Point[] polygon;        // Titik-titik sudut poligon bidang tanah (CCW)
        bool isDisputed;        // dikontrol COURT_ROLE (MA/PTUN)
        bool isMortgaged;       // dikontrol BANK_ROLE (Hak Tanggungan)
        address mortgagedTo;
        uint256 updatedAt;
        bool exists;
    }

    mapping(string => LandCertificate) public certificates;
    string[] public registeredNibs;

    event RoleGranted(bytes32 indexed role, address indexed account);
    event LandRegistered(string nib, string ownerName, bytes32 pdfHash, uint256 vertexCount, address indexed byBpn);
    event LandTransferred(string nib, string oldOwner, string newOwner, address indexed byPpat);
    event DisputeUpdated(string nib, bool isDisputed, string reason, address indexed byCourt);
    event MortgageUpdated(string nib, bool isMortgaged, address indexed byBank);

    modifier onlyAdmin() {
        require(msg.sender == consortiumAdmin, "DITOLAK: Hanya Admin Konsorsium");
        _;
    }

    modifier onlyRole(bytes32 _role) {
        require(roles[_role][msg.sender], "DITOLAK: Akun tidak memiliki hak akses role ini");
        _;
    }

    constructor() {
        consortiumAdmin = msg.sender;
    }

    function grantRole(bytes32 _role, address _account) external onlyAdmin {
        roles[_role][_account] = true;
        emit RoleGranted(_role, _account);
    }

    // =========================================================================
    // 1. BPN: Terbitkan sertifikat baru dengan wilayah POLIGON fleksibel
    //    + anti-NIB ganda & anti-tumpang tindih poligon (exact 2D geometry)
    // =========================================================================
    function registerLand(
        string memory _nib,
        string memory _ownerName,
        bytes32 _pdfHash,
        Point[] memory _polygon
    ) external onlyRole(BPN_ROLE) {
        require(!certificates[_nib].exists, "DITOLAK: NIB sudah terdaftar");
        require(
            _polygon.length >= 3 && _polygon.length <= 20,
            "DITOLAK: Poligon harus memiliki minimal 3 dan maksimal 20 titik koordinat"
        );

        // Validasi luas non-nol & normalisasi urutan titik ke Counter-Clockwise (CCW)
        int256 area2 = _signedArea2(_polygon);
        require(area2 != 0, "DITOLAK: Luas wilayah poligon tidak valid (nol atau segaris)");
        if (area2 < 0) {
            _reversePolygon(_polygon);
        }

        // Validasi poligon sederhana (tidak boleh ada sisi yang saling memotong)
        require(!_isSelfIntersecting(_polygon), "DITOLAK: Garis tepi poligon tidak boleh saling memotong");

        BoundingBox memory newBox = _computeBoundingBox(_polygon);

        // Cek anti-tumpang tindih terhadap seluruh bidang tanah terdaftar
        for (uint256 i = 0; i < registeredNibs.length; i++) {
            LandCertificate storage existing = certificates[registeredNibs[i]];

            // Fast-path AABB: jika bounding box terpisah, pasti tidak tumpang tindih
            bool aabbDisjoint = (newBox.maxLat <= existing.area.minLat) ||
                                (newBox.minLat >= existing.area.maxLat) ||
                                (newBox.maxLng <= existing.area.minLng) ||
                                (newBox.minLng >= existing.area.maxLng);

            if (!aabbDisjoint) {
                Point[] memory existingPoly = existing.polygon;
                require(
                    !_polygonsOverlap(_polygon, existingPoly),
                    string.concat("DITOLAK: Wilayah poligon tumpang tindih dengan sertifikat ", existing.nib)
                );
            }
        }

        LandCertificate storage cert = certificates[_nib];
        cert.nib = _nib;
        cert.ownerName = _ownerName;
        cert.pdfHash = _pdfHash;
        cert.area = newBox;
        cert.isDisputed = false;
        cert.isMortgaged = false;
        cert.mortgagedTo = address(0);
        cert.updatedAt = block.timestamp;
        cert.exists = true;

        for (uint256 i = 0; i < _polygon.length; i++) {
            cert.polygon.push(_polygon[i]);
        }

        registeredNibs.push(_nib);

        emit LandRegistered(_nib, _ownerName, _pdfHash, _polygon.length, msg.sender);
    }

    // 2. PPAT: Balik nama kepemilikan
    function transferLand(
        string memory _nib,
        string memory _newOwner,
        bytes32 _newPdfHash
    ) external onlyRole(PPAT_ROLE) {
        LandCertificate storage cert = certificates[_nib];
        require(cert.exists, "DITOLAK: Sertifikat tidak ditemukan");
        require(!cert.isDisputed, "DITOLAK: Tanah sedang diblokir sengketa Pengadilan");
        require(!cert.isMortgaged, "DITOLAK: Tanah masih terikat Hak Tanggungan Bank");

        string memory oldOwner = cert.ownerName;
        cert.ownerName = _newOwner;
        cert.pdfHash = _newPdfHash;
        cert.updatedAt = block.timestamp;

        emit LandTransferred(_nib, oldOwner, _newOwner, msg.sender);
    }

    // 3. BANK (End-User Institusional): Pasang & lepas Hak Tanggungan
    function setMortgage(string memory _nib) external onlyRole(BANK_ROLE) {
        LandCertificate storage cert = certificates[_nib];
        require(cert.exists, "DITOLAK: Sertifikat tidak ditemukan");
        require(!cert.isDisputed, "DITOLAK: Tanah dalam sengketa, tidak bisa diagunkan");
        require(!cert.isMortgaged, "DITOLAK: Tanah sudah diagunkan di bank lain");

        cert.isMortgaged = true;
        cert.mortgagedTo = msg.sender;
        cert.updatedAt = block.timestamp;

        emit MortgageUpdated(_nib, true, msg.sender);
    }

    function releaseMortgage(string memory _nib) external onlyRole(BANK_ROLE) {
        LandCertificate storage cert = certificates[_nib];
        require(cert.exists, "DITOLAK: Sertifikat tidak ditemukan");
        require(cert.isMortgaged && cert.mortgagedTo == msg.sender, "DITOLAK: Hanya bank pemegang agunan yang boleh melepas");

        cert.isMortgaged = false;
        cert.mortgagedTo = address(0);
        cert.updatedAt = block.timestamp;

        emit MortgageUpdated(_nib, false, msg.sender);
    }

    // 4. MAHKAMAH AGUNG / PTUN: Blokir & buka status sengketa
    function setDisputeStatus(
        string memory _nib,
        bool _status,
        string memory _reason
    ) external onlyRole(COURT_ROLE) {
        LandCertificate storage cert = certificates[_nib];
        require(cert.exists, "DITOLAK: Sertifikat tidak ditemukan");
        if (_status) {
            require(!cert.isDisputed, "DITOLAK: Sertifikat sudah berstatus dalam sengketa");
        } else {
            require(cert.isDisputed, "DITOLAK: Sertifikat tidak sedang dalam status sengketa");
        }

        cert.isDisputed = _status;
        cert.updatedAt = block.timestamp;

        emit DisputeUpdated(_nib, _status, _reason, msg.sender);
    }

    // 5. PUBLIK / MASYARAKAT / BANK: Verifikasi dokumen off-chain (read-only)
    function verifyCertificate(string memory _nib, bytes32 _pdfHash)
        external
        view
        returns (
            bool hashMatches,
            string memory ownerName,
            bool isDisputed,
            bool isMortgaged
        )
    {
        LandCertificate storage cert = certificates[_nib];
        require(cert.exists, "Sertifikat tidak terdaftar di blockchain");
        return (cert.pdfHash == _pdfHash, cert.ownerName, cert.isDisputed, cert.isMortgaged);
    }

    // 6. VIEW HELPERS: Query daftar NIB & detail sertifikat lengkap dengan poligon
    function getAllNibs() external view returns (string[] memory) {
        return registeredNibs;
    }

    function getAllCertificates() external view returns (LandCertificate[] memory) {
        uint256 len = registeredNibs.length;
        LandCertificate[] memory result = new LandCertificate[](len);
        for (uint256 i = 0; i < len; i++) {
            result[i] = certificates[registeredNibs[i]];
        }
        return result;
    }

    function getCertificate(string memory _nib) external view returns (LandCertificate memory) {
        return certificates[_nib];
    }

    // =========================================================================
    // INTERNAL 2D POLYGON GEOMETRY HELPERS (EXACT INTEGER ARITHMETIC)
    // =========================================================================

    function _signedArea2(Point[] memory poly) internal pure returns (int256 area2) {
        uint256 n = poly.length;
        for (uint256 i = 0; i < n; i++) {
            uint256 next = (i + 1) % n;
            area2 += (poly[i].lng * poly[next].lat) - (poly[next].lng * poly[i].lat);
        }
    }

    function _reversePolygon(Point[] memory poly) internal pure {
        uint256 n = poly.length;
        for (uint256 i = 0; i < n / 2; i++) {
            Point memory tmp = poly[i];
            poly[i] = poly[n - 1 - i];
            poly[n - 1 - i] = tmp;
        }
    }

    function _computeBoundingBox(Point[] memory poly) internal pure returns (BoundingBox memory box) {
        box.minLat = poly[0].lat;
        box.maxLat = poly[0].lat;
        box.minLng = poly[0].lng;
        box.maxLng = poly[0].lng;
        for (uint256 i = 1; i < poly.length; i++) {
            if (poly[i].lat < box.minLat) box.minLat = poly[i].lat;
            if (poly[i].lat > box.maxLat) box.maxLat = poly[i].lat;
            if (poly[i].lng < box.minLng) box.minLng = poly[i].lng;
            if (poly[i].lng > box.maxLng) box.maxLng = poly[i].lng;
        }
    }

    function _cross(
        int256 ax,
        int256 ay,
        int256 bx,
        int256 by,
        int256 cx,
        int256 cy
    ) internal pure returns (int256) {
        return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    }

    function _onSegment(
        int256 px,
        int256 py,
        int256 ax,
        int256 ay,
        int256 bx,
        int256 by
    ) internal pure returns (bool) {
        if (_cross(ax, ay, bx, by, px, py) != 0) return false;
        int256 minX = ax < bx ? ax : bx;
        int256 maxX = ax > bx ? ax : bx;
        int256 minY = ay < by ? ay : by;
        int256 maxY = ay > by ? ay : by;
        return px >= minX && px <= maxX && py >= minY && py <= maxY;
    }

    function _segmentsProperlyCross(
        Point memory a1,
        Point memory a2,
        Point memory b1,
        Point memory b2
    ) internal pure returns (bool) {
        int256 d1 = _cross(a1.lng, a1.lat, a2.lng, a2.lat, b1.lng, b1.lat);
        int256 d2 = _cross(a1.lng, a1.lat, a2.lng, a2.lat, b2.lng, b2.lat);
        int256 d3 = _cross(b1.lng, b1.lat, b2.lng, b2.lat, a1.lng, a1.lat);
        int256 d4 = _cross(b1.lng, b1.lat, b2.lng, b2.lat, a2.lng, a2.lat);

        bool sepA = (d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0);
        bool sepB = (d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0);
        return sepA && sepB;
    }

    function _segmentsIntersectInclusive(
        Point memory a1,
        Point memory a2,
        Point memory b1,
        Point memory b2
    ) internal pure returns (bool) {
        if (_segmentsProperlyCross(a1, a2, b1, b2)) return true;
        if (_onSegment(b1.lng, b1.lat, a1.lng, a1.lat, a2.lng, a2.lat)) return true;
        if (_onSegment(b2.lng, b2.lat, a1.lng, a1.lat, a2.lng, a2.lat)) return true;
        if (_onSegment(a1.lng, a1.lat, b1.lng, b1.lat, b2.lng, b2.lat)) return true;
        if (_onSegment(a2.lng, a2.lat, b1.lng, b1.lat, b2.lng, b2.lat)) return true;
        return false;
    }

    function _isSelfIntersecting(Point[] memory poly) internal pure returns (bool) {
        uint256 n = poly.length;
        for (uint256 i = 0; i < n; i++) {
            uint256 iNext = (i + 1) % n;
            if (poly[i].lat == poly[iNext].lat && poly[i].lng == poly[iNext].lng) {
                return true;
            }
            for (uint256 j = i + 2; j < n; j++) {
                // Lewati pasangan sisi yang bersebelahan (termasuk sisi terakhir dengan sisi pertama)
                if (i == 0 && j == n - 1) continue;
                uint256 jNext = (j + 1) % n;
                if (_segmentsIntersectInclusive(poly[i], poly[iNext], poly[j], poly[jNext])) {
                    return true;
                }
            }
        }
        return false;
    }

    function _edgeRayTest(
        int256 px,
        int256 py,
        Point memory a,
        Point memory b,
        int256 scale
    ) internal pure returns (bool onEdge, bool crosses) {
        int256 ax = a.lng * scale;
        int256 ay = a.lat * scale;
        int256 bx = b.lng * scale;
        int256 by = b.lat * scale;

        if (_onSegment(px, py, ax, ay, bx, by)) {
            return (true, false);
        }

        if ((ay > py) != (by > py)) {
            int256 dy = by - ay;
            bool hit = dy > 0
                ? ((px - ax) * dy < (py - ay) * (bx - ax))
                : ((px - ax) * dy > (py - ay) * (bx - ax));
            return (false, hit);
        }
        return (false, false);
    }

    // Ray-casting eksak (integer) dengan skala (1 untuk titik sudut, 2 untuk titik tengah sisi)
    // Mengembalikan true HANYA jika titik berada ketat di dalam poligon (bukan di garis tepi)
    function _isStrictlyInside(
        int256 px,
        int256 py,
        Point[] memory poly,
        int256 scale
    ) internal pure returns (bool) {
        uint256 n = poly.length;
        bool inside = false;

        for (uint256 i = 0; i < n; i++) {
            (bool onEdge, bool crosses) = _edgeRayTest(px, py, poly[i], poly[(i + 1) % n], scale);
            if (onEdge) return false;
            if (crosses) inside = !inside;
        }
        return inside;
    }

    // Cek apakah dua sisi kolinear saling tumpang tindih dengan arah SAMA (keduanya CCW -> interior tumpang tindih)
    function _collinearSameDirOverlap(
        Point memory a1,
        Point memory a2,
        Point memory b1,
        Point memory b2
    ) internal pure returns (bool) {
        if (_cross(a1.lng, a1.lat, a2.lng, a2.lat, b1.lng, b1.lat) != 0) return false;
        if (_cross(a1.lng, a1.lat, a2.lng, a2.lat, b2.lng, b2.lat) != 0) return false;

        // Arah sama jika dot product > 0 (bidang berdampingan sah selalu berlawanan arah / dot < 0)
        if ((a2.lng - a1.lng) * (b2.lng - b1.lng) + (a2.lat - a1.lat) * (b2.lat - b1.lat) <= 0) {
            return false;
        }

        // Cek proyeksi 1D memiliki panjang irisan > 0
        if (a1.lng != a2.lng) {
            return _intervalsOverlapStrict(a1.lng, a2.lng, b1.lng, b2.lng);
        }
        return _intervalsOverlapStrict(a1.lat, a2.lat, b1.lat, b2.lat);
    }

    function _intervalsOverlapStrict(
        int256 a1,
        int256 a2,
        int256 b1,
        int256 b2
    ) internal pure returns (bool) {
        int256 aMin = a1 < a2 ? a1 : a2;
        int256 aMax = a1 > a2 ? a1 : a2;
        int256 bMin = b1 < b2 ? b1 : b2;
        int256 bMax = b1 > b2 ? b1 : b2;
        return (aMin > bMin ? aMin : bMin) < (aMax < bMax ? aMax : bMax);
    }

    function _polygonsOverlap(Point[] memory a, Point[] memory b) internal pure returns (bool) {
        uint256 na = a.length;
        uint256 nb = b.length;

        // 1. Cek perpotongan sisi secara ketat & kolinear searah (identik/berhimpit satu sisi dalam)
        for (uint256 i = 0; i < na; i++) {
            uint256 iNext = (i + 1) % na;
            for (uint256 j = 0; j < nb; j++) {
                uint256 jNext = (j + 1) % nb;
                if (_segmentsProperlyCross(a[i], a[iNext], b[j], b[jNext])) {
                    return true;
                }
                if (_collinearSameDirOverlap(a[i], a[iNext], b[j], b[jNext])) {
                    return true;
                }
            }
        }

        // 2. Cek apakah ada titik sudut atau titik tengah sisi A di dalam ketat B
        for (uint256 i = 0; i < na; i++) {
            if (_isStrictlyInside(a[i].lng, a[i].lat, b, 1)) {
                return true;
            }
            uint256 iNext = (i + 1) % na;
            if (_isStrictlyInside(a[i].lng + a[iNext].lng, a[i].lat + a[iNext].lat, b, 2)) {
                return true;
            }
        }

        // 3. Cek apakah ada titik sudut atau titik tengah sisi B di dalam ketat A
        for (uint256 j = 0; j < nb; j++) {
            if (_isStrictlyInside(b[j].lng, b[j].lat, a, 1)) {
                return true;
            }
            uint256 jNext = (j + 1) % nb;
            if (_isStrictlyInside(b[j].lng + b[jNext].lng, b[j].lat + b[jNext].lat, a, 2)) {
                return true;
            }
        }

        return false;
    }
}
