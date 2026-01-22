-- Sentinel-MCP Database Schema
-- PostgreSQL initialization script

-- ============================================================================
-- Create Audit Log Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    action_type VARCHAR(50) NOT NULL,
    tool_name VARCHAR(100),
    target VARCHAR(255),
    args JSONB,
    result JSONB,
    status VARCHAR(20) NOT NULL,
    error_message TEXT,
    duration_ms INTEGER,
    
    -- Indexes for common queries
    CONSTRAINT valid_status CHECK (status IN ('success', 'error', 'blocked', 'pending'))
);

CREATE INDEX idx_audit_logs_session_id ON audit_logs(session_id);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX idx_audit_logs_tool_name ON audit_logs(tool_name);
CREATE INDEX idx_audit_logs_status ON audit_logs(status);

-- ============================================================================
-- Create Sessions Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS sessions (
    session_id VARCHAR(255) PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL,
    mission_objective TEXT,
    current_phase VARCHAR(50),
    allowed_targets JSONB,
    metadata JSONB,
    
    CONSTRAINT valid_session_status CHECK (status IN ('active', 'completed', 'failed', 'paused'))
);

CREATE INDEX idx_sessions_status ON sessions(status);
CREATE INDEX idx_sessions_created_at ON sessions(created_at DESC);

-- ============================================================================
-- Create Findings Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS findings (
    id BIGSERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL REFERENCES sessions(session_id),
    discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    tool_name VARCHAR(100) NOT NULL,
    finding_type VARCHAR(100) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    cvss_score DECIMAL(3,1),
    target VARCHAR(255) NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    evidence JSONB,
    remediation TEXT,
    false_positive BOOLEAN DEFAULT FALSE,
    validated BOOLEAN DEFAULT FALSE,
    
    CONSTRAINT valid_severity CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info'))
);

CREATE INDEX idx_findings_session_id ON findings(session_id);
CREATE INDEX idx_findings_severity ON findings(severity);
CREATE INDEX idx_findings_discovered_at ON findings(discovered_at DESC);
CREATE INDEX idx_findings_false_positive ON findings(false_positive) WHERE false_positive = FALSE;

-- ============================================================================
-- Create Reports Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS reports (
    id BIGSERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL REFERENCES sessions(session_id),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    report_type VARCHAR(50) NOT NULL,
    format VARCHAR(20) NOT NULL,
    file_path TEXT,
    file_size_bytes BIGINT,
    findings_count INTEGER,
    metadata JSONB,
    
    CONSTRAINT valid_format CHECK (format IN ('pdf', 'html', 'json', 'markdown'))
);

CREATE INDEX idx_reports_session_id ON reports(session_id);
CREATE INDEX idx_reports_generated_at ON reports(generated_at DESC);

-- ============================================================================
-- Create Function to Update 'updated_at' Timestamp
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Grant Permissions
-- ============================================================================

GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO sentinel;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sentinel;

-- ============================================================================
-- Insert Sample Data (for testing)
-- ============================================================================

-- Uncomment for development/testing
-- INSERT INTO sessions (session_id, status, mission_objective, current_phase, allowed_targets)
-- VALUES ('test-session-001', 'active', 'Reconnaissance of localhost', 'reconnaissance', '["localhost", "127.0.0.1"]');
