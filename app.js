/* شركة جوكر — المنطق */
(function () {
    'use strict';

   var SOURCE = window.JOKER_TEAM || { company: {}, agents: [] };
    var LS_ROSTER = 'joker-company.roster.v1';
    var LS_LOG = 'joker-company.log.v1';

   var STATUS = {
         working: { label: 'شغال', color: '#e6bd63', glow: 'rgba(230,189,99,.55)' },
         ready:   { label: 'جاهز', color: '#9aa3ad', glow: 'rgba(154,163,173,.30)' },
         done:    { label: 'خلص',  color: '#49d98a', glow: 'rgba(73,217,138,.45)' }
   };
    var STATE_ORDER = ['working', 'ready', 'done'];
    var TEAM_ORDER = ['video', 'code', 'social', 'office'];
    var TEAM_LABEL = { video: 'فيديو', code: 'برمجة', social: 'سوشيال', office: 'مكتب المدير' };
    var TABS = [
      { id: 'overview', label: 'نظرة عامة' },
      { id: 'video', label: 'فيديو' },
      { id: 'code', label: 'برمجة' },
      { id: 'social', label: 'سوشيال' },
      { id: 'office', label: 'مكتب المدير' }
        ];

   /* مواضع الجلوس في الأوضة (إحداثيات الـ SVG 1000×820) */
   var ARENA = [[500, 160], [268, 160], [732, 160]
