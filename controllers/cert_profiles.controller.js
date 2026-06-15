const certProfiles = require('../services/cert_profiles.service');

exports.listCertProfiles = (req, res) => {
    try {
        const result = certProfiles.getProfilesByDepartment({
            department: req.query.department,
            type: req.query.type
        });
        res.json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({
            ok: false,
            department: req.query.department || '',
            type: req.query.type || '',
            profiles: error.profiles || [],
            error: error.message || 'No se pudieron cargar los perfiles CERT.'
        });
    }
};
