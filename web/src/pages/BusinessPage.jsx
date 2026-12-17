import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuthState, useDataState } from '../context/AppContext';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';

export function BusinessPage() {
  const { user, businesses, activeBusiness, switchBusiness, createBusiness, joinBusiness, updateBusiness } =
    useAuthState();
  const { metadata, refreshAll } = useDataState();

  const [selectedBizId, setSelectedBizId] = useState(activeBusiness?.business_id || businesses[0]?.business_id || '');
  const selectedBiz = businesses.find((b) => b.business_id === selectedBizId) || activeBusiness || businesses[0] || null;
  const isAdmin = selectedBiz?.role === 'owner' || selectedBiz?.role === 'manager';

  // Edit business state
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('Supermarket');
  const [editLocation, setEditLocation] = useState('');
  const [savingBiz, setSavingBiz] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Members state
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('member');
  const [addingMember, setAddingMember] = useState(false);

  // Create / Join business state
  const [newBizName, setNewBizName] = useState('');
  const [newBizType, setNewBizType] = useState('Supermarket');
  const [newBizLocation, setNewBizLocation] = useState('');
  const [creatingBiz, setCreatingBiz] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joiningBiz, setJoiningBiz] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedBizId && (activeBusiness?.business_id || businesses[0]?.business_id)) {
      setSelectedBizId(activeBusiness?.business_id || businesses[0]?.business_id);
    }
  }, [activeBusiness, businesses, selectedBizId]);

  useEffect(() => {
    if (selectedBiz) {
      setEditName(selectedBiz.name || '');
      setEditType(selectedBiz.business_type || 'Supermarket');
      setEditLocation(selectedBiz.location || '');
    }
  }, [selectedBiz]);

  const loadMembers = useCallback(async (bizId) => {
    if (!bizId) return;
    setLoadingMembers(true);
    try {
      const res = await api.getBusinessMembers(bizId);
      setMembers(res.members || []);
    } catch (err) {
      setError(err.message || 'Unable to load business members.');
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  useEffect(() => {
    if (selectedBiz?.business_id) {
      loadMembers(selectedBiz.business_id);
    }
  }, [selectedBiz?.business_id, loadMembers]);

  const handleSaveBusiness = async (e) => {
    e.preventDefault();
    if (!selectedBiz) return;
    setSavingBiz(true);
    setError('');
    setFeedback('');
    try {
      await updateBusiness(selectedBiz.business_id, {
        name: editName.trim(),
        business_type: editType,
        location: editLocation.trim(),
      });
      setFeedback('Business profile updated.');
    } catch (err) {
      setError(err.message || 'Failed to update business profile.');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleRotateInvite = async () => {
    if (!selectedBiz) return;
    setSavingBiz(true);
    setError('');
    setFeedback('');
    try {
      await updateBusiness(selectedBiz.business_id, { rotate_invite_code: true });
      setFeedback('Generated a fresh invite code.');
    } catch (err) {
      setError(err.message || 'Failed to rotate invite code.');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!selectedBiz?.invite_code) return;
    try {
      await navigator.clipboard.writeText(selectedBiz.invite_code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedBiz) return;
    setAddingMember(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.addBusinessMember(selectedBiz.business_id, {
        email: memberEmail.trim(),
        role: memberRole,
      });
      setMembers(res.members || []);
      setMemberEmail('');
      setFeedback('Team member associated with business.');
    } catch (err) {
      setError(err.message || 'Failed to associate user.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (targetUserId) => {
    if (!selectedBiz) return;
    setError('');
    setFeedback('');
    try {
      const res = await api.removeBusinessMember(selectedBiz.business_id, targetUserId);
      if (targetUserId === user?.user_id) {
        await refreshAll({ silent: true });
      } else {
        setMembers(res.members || []);
      }
      setFeedback('Membership updated.');
    } catch (err) {
      setError(err.message || 'Unable to remove member.');
    }
  };

  const handleCreateBusiness = async (e) => {
    e.preventDefault();
    setCreatingBiz(true);
    setError('');
    setFeedback('');
    try {
      const res = await createBusiness({
        name: newBizName.trim(),
        business_type: newBizType,
        location: newBizLocation.trim(),
      });
      setNewBizName('');
      setNewBizLocation('');
      if (res.business?.business_id) setSelectedBizId(res.business.business_id);
      setFeedback(`Created and switched to ${res.business?.name || 'new business'}.`);
    } catch (err) {
      setError(err.message || 'Failed to create business profile.');
    } finally {
      setCreatingBiz(false);
    }
  };

  const handleJoinBusiness = async (e) => {
    e.preventDefault();
    setJoiningBiz(true);
    setError('');
    setFeedback('');
    try {
      const res = await joinBusiness(joinCode.trim().toUpperCase());
      setJoinCode('');
      if (res.business?.business_id) setSelectedBizId(res.business.business_id);
      setFeedback(`Joined ${res.business?.name || 'business'} successfully.`);
    } catch (err) {
      setError(err.message || 'Failed to join business.');
    } finally {
      setJoiningBiz(false);
    }
  };

  const inputClass =
    'min-h-[40px] w-full rounded-lg border border-white/15 bg-[#0C0F08] px-3 py-2 text-xs text-[#F4F6EF] placeholder:text-[#848D78] transition-colors hover:border-white/28 focus:border-[#C6FA32] focus:outline-none focus:ring-2 focus:ring-[#C6FA32]/20';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Account & Organizations"
        title="Business Profiles &"
        accent="Team Access"
        description={`Signed in as ${user?.full_name || ''} (${user?.email || ''}). Manage business profiles, invite teammates, and switch active workspaces.`}
        rightSlot={
          <Link
            to="/dashboard"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DC] hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        }
      />

      {feedback && (
        <div
          role="status"
          className="mb-6 flex items-center gap-2 rounded-xl border border-[#C6FA32]/40 bg-[#C6FA32]/12 px-4 py-2.5 text-xs text-[#C6FA32]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-2 rounded-xl border border-[#E86A50]/45 bg-[#E86A50]/10 px-4 py-2.5 text-xs text-[#F4B4A6]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#E86A50]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Authorized Business List + Create / Join */}
        <div className="space-y-6 lg:col-span-5">
          <SurfaceCard className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#F4F6EF]">Your Businesses ({businesses.length})</h2>
              </div>
              <StatusPill status="limeOutline">Active</StatusPill>
            </div>

            <div className="space-y-2.5">
              {businesses.map((biz) => {
                const isSelected = selectedBiz?.business_id === biz.business_id;
                const isActive = activeBusiness?.business_id === biz.business_id;
                return (
                  <div
                    key={biz.business_id}
                    className={`rounded-xl border p-3.5 transition ${
                      isSelected ? 'border-[#C6FA32]/50 bg-[#C6FA32]/[0.08]' : 'border-white/[0.08] bg-[#090D06]/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedBizId(biz.business_id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#F4F6EF]">{biz.name}</span>
                          {isActive && <StatusPill status="lime">Active</StatusPill>}
                        </div>
                        <div className="mt-0.5 font-tech text-[11px] text-[#9CA590]">
                          {biz.business_id} · {biz.business_type}
                          {biz.location ? ` · ${biz.location}` : ''}
                        </div>
                      </button>
                      <StatusPill status="neutral">{biz.role}</StatusPill>
                    </div>

                    {!isActive && (
                      <div className="mt-2.5 border-t border-white/[0.06] pt-2">
                        <button
                          type="button"
                          onClick={() => switchBusiness(biz.business_id)}
                          className="font-tech text-[11px] text-[#C6FA32] hover:underline"
                        >
                          Switch active workspace →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5">
            <h3 className="flex items-center gap-2 font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create New Business Profile</span>
            </h3>
            <form onSubmit={handleCreateBusiness} className="mt-3.5 space-y-3">
              <input
                type="text"
                required
                aria-label="New business or branch name"
                minLength={2}
                maxLength={120}
                value={newBizName}
                onChange={(e) => setNewBizName(e.target.value)}
                placeholder="Business / branch name"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  aria-label="New business facility type"
                  value={newBizType}
                  onChange={(e) => setNewBizType(e.target.value)}
                  className={`verdant-select ${inputClass} font-tech`}
                >
                  {(metadata.business_types || ['Supermarket', 'Restaurant', 'Cloud Kitchen', 'Cafeteria']).map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="New business city or branch location"
                  maxLength={120}
                  value={newBizLocation}
                  onChange={(e) => setNewBizLocation(e.target.value)}
                  placeholder="City / branch"
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                disabled={creatingBiz}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-[#C6FA32] px-4 py-1.5 text-xs font-semibold text-[#080A07] hover:bg-[#D4FC65] disabled:opacity-50"
              >
                {creatingBiz && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Create Business</span>
              </button>
            </form>
          </SurfaceCard>

          <SurfaceCard className="p-5">
            <h3 className="flex items-center gap-2 font-tech text-xs uppercase tracking-wider text-[#E4E9DC]">
              <KeyRound className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
              <span>Join Existing Business by Invite Code</span>
            </h3>
            <form onSubmit={handleJoinBusiness} className="mt-3 flex gap-2">
              <input
                type="text"
                required
                aria-label="Business invitation code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="VRD-XXXX-XXXX"
                className={`${inputClass} font-tech uppercase tracking-wider`}
              />
              <button
                type="submit"
                disabled={joiningBiz}
                className="shrink-0 rounded-full border border-[#C6FA32]/40 bg-[#C6FA32]/12 px-4 py-1.5 font-tech text-xs text-[#C6FA32] hover:bg-[#C6FA32]/22 disabled:opacity-50"
              >
                {joiningBiz ? 'Joining...' : 'Join'}
              </button>
            </form>
          </SurfaceCard>
        </div>

        {/* Right: Selected Business Profile Settings + Team Members */}
        <div className="space-y-6 lg:col-span-7">
          {selectedBiz && (
            <>
              <SurfaceCard variant="elevated" className="p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <div className="font-tech text-[11px] uppercase tracking-wider text-[#C6FA32]">
                      {selectedBiz.business_id} · Profile &amp; Invite Code
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-[#F4F6EF]">{selectedBiz.name}</h2>
                  </div>
                  <StatusPill status={isAdmin ? 'limeOutline' : 'neutral'}>
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    <span>Your role: {selectedBiz.role}</span>
                  </StatusPill>
                </div>

                {selectedBiz.invite_code && (
                  <div className="verdant-sub-surface mb-5 flex flex-wrap items-center justify-between gap-3 border-[#C6FA32]/25 px-4 py-3">
                    <div>
                      <div className="font-tech text-[10.5px] uppercase text-[#9CA590]">
                        Team Invite Code (share with teammates)
                      </div>
                      <div className="mt-0.5 font-tech text-base font-semibold tracking-widest text-[#C6FA32]">
                        {selectedBiz.invite_code}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 font-tech text-xs text-[#E4E9DC] hover:border-[#C6FA32]/45 hover:text-[#C6FA32]"
                      >
                        {copiedCode ? <Check className="h-3.5 w-3.5 text-[#C6FA32]" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingBiz}
                        onClick={handleRotateInvite}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 font-tech text-xs text-[#9CA590] hover:border-white/30 hover:text-[#F4F6EF]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Rotate</span>
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveBusiness} className="space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="edit-biz-name" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                        Name
                      </label>
                      <input
                        id="edit-biz-name"
                        type="text"
                        disabled={!isAdmin}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-biz-type" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                        Facility Type
                      </label>
                      <select
                        id="edit-biz-type"
                        disabled={!isAdmin}
                        value={editType}
                        onChange={(e) => setEditType(e.target.value)}
                        className={`verdant-select ${inputClass} font-tech`}
                      >
                        {(metadata.business_types || ['Supermarket', 'Restaurant', 'Cloud Kitchen', 'Cafeteria']).map(
                          (bt) => (
                            <option key={bt} value={bt}>
                              {bt}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="edit-biz-loc" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                        Location
                      </label>
                      <input
                        id="edit-biz-loc"
                        type="text"
                        disabled={!isAdmin}
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingBiz}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#C6FA32] px-5 py-1.5 text-xs font-semibold text-[#080A07] hover:bg-[#D4FC65] disabled:opacity-50"
                      >
                        {savingBiz && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        <span>Save Profile Changes</span>
                      </button>
                    </div>
                  )}
                </form>
              </SurfaceCard>

              <SurfaceCard className="p-6">
                <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-[#F4F6EF]">
                      Authorized Team Members ({members.length})
                    </h3>
                  </div>
                  {loadingMembers && <Loader2 className="h-4 w-4 animate-spin text-[#C6FA32]" aria-hidden="true" />}
                </div>

                {isAdmin && (
                  <form onSubmit={handleAddMember} className="mb-5 flex flex-wrap gap-2">
                    <input
                      type="email"
                      required
                      aria-label="Team member email address"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      placeholder="Registered user's email..."
                      className={`${inputClass} min-w-[200px] flex-1`}
                    />
                    <select
                      aria-label="Team member role"
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      className="verdant-select min-h-[40px] rounded-lg border border-white/15 bg-[#0C0F08] px-3 py-2 font-tech text-xs text-[#F4F6EF] transition-colors hover:border-white/28 focus:border-[#C6FA32] focus:outline-none focus:ring-2 focus:ring-[#C6FA32]/20"
                    >
                      <option value="member">Member</option>
                      <option value="manager">Manager</option>
                      {selectedBiz.role === 'owner' && <option value="owner">Owner</option>}
                    </select>
                    <button
                      type="submit"
                      disabled={addingMember}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#C6FA32] px-4 py-1.5 text-xs font-semibold text-[#080A07] hover:bg-[#D4FC65] disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{addingMember ? 'Adding...' : 'Associate User'}</span>
                    </button>
                  </form>
                )}

                <div className="space-y-2">
                  {members.map((m) => (
                    <div
                      key={m.user_id}
                      className="verdant-sub-surface flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-medium text-[#F4F6EF]">
                          <span>{m.full_name}</span>
                          {m.user_id === user?.user_id && <StatusPill status="limeOutline">You</StatusPill>}
                        </div>
                        <div className="font-tech text-[11px] text-[#9CA590]">
                          {m.email} · Joined {String(m.joined_at || '').slice(0, 10)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={m.role === 'owner' ? 'lime' : m.role === 'manager' ? 'amber' : 'neutral'}>
                          {m.role}
                        </StatusPill>
                        {(isAdmin || m.user_id === user?.user_id) && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.user_id)}
                            aria-label={`Remove ${m.full_name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8C9580] hover:bg-white/[0.06] hover:text-[#F49A87]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </SurfaceCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
