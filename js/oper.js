dayjs.extend(window.dayjs_plugin_relativeTime)
dayjs.locale('zh-cn')

function get_info(callback) {
  chrome.storage.sync.get(
    {
      apiUrl: '',
      apiTokens: '',
      hidetag: '',
      showtag: '',
      memo_lock: '',
      open_action: '',
      open_content: '',
      userid: ''
    },
    function (items) {
      var flag = false
      var returnObject = {}
      if (items.apiUrl === '' || items.repo === '') {
        flag = false
      } else {
        flag = true
      }
      returnObject.status = flag
      returnObject.apiUrl = items.apiUrl
      returnObject.apiTokens = items.apiTokens
      returnObject.hidetag = items.hidetag
      returnObject.showtag = items.showtag
      returnObject.memo_lock = items.memo_lock
      returnObject.open_content = items.open_content
      returnObject.open_action = items.open_action
      returnObject.userid = items.userid

      if (callback) callback(returnObject)
    }
  )
}

// 清除徽章（如果有）
if (chrome.action && chrome.action.setBadgeText) {
  chrome.action.setBadgeText({text: ''});
}

get_info(function (info) {
  if (info.status) {
    //已经有绑定信息了，折叠
    $('#blog_info').hide()
  }
  var memoNow = info.memo_lock
  if (memoNow == '') {
    // 默认设置为PRIVATE（仅自己可见），避免服务器禁用公开备忘录时出现403错误
    chrome.storage.sync.set(
      { memo_lock: 'PRIVATE' }
    )
    $("#lock-now").text(chrome.i18n.getMessage("lockPrivate"))
  }
  if (memoNow == "PUBLIC") {
    $("#lock-now").text(chrome.i18n.getMessage("lockPublic"))
  } else if (memoNow == "PRIVATE") {
    $("#lock-now").text(chrome.i18n.getMessage("lockPrivate"))
  } else if (memoNow == "PROTECTED") {
    $("#lock-now").text(chrome.i18n.getMessage("lockProtected"))
  }
  $('#apiUrl').val(info.apiUrl)
  $('#apiTokens').val(info.apiTokens)
  $('#hideInput').val(info.hidetag)
  $('#showInput').val(info.showtag)
  if (info.open_action === 'upload_image') {
    //打开的时候就是上传图片
    uploadImage(info.open_content)
  } else {
    const $textarea = $("textarea[name=text]");
    $textarea.val(info.open_content);
    // 内容加载后调整高度
    setTimeout(function() {
      if ($textarea[0]) {
        autoResizeTextarea($textarea[0]);
      }
    }, 50);
  }
  //从localstorage 里面读取数据
  setTimeout(get_info, 1)
})

// 自动调整textarea高度
function autoResizeTextarea(textarea) {
  textarea.style.height = 'auto';
  const newHeight = Math.min(Math.max(textarea.scrollHeight, 40), 400);
  textarea.style.height = newHeight + 'px';
}

// 初始化textarea
const $textarea = $("textarea[name=text]");
$textarea.focus();

// 初始调整高度
autoResizeTextarea($textarea[0]);

// 监听输入，自动调整高度
$textarea.on('input', function() {
  autoResizeTextarea(this);
});

//监听输入结束，保存未发送内容到本地
$textarea.blur(function () {
  chrome.storage.sync.set(
    { open_action: 'save_text', open_content: $textarea.val() }
  )
})

$textarea.on('keydown', function (ev) {
  if (ev.code === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
    $('#content_submit_text').click()
  }
})

//监听拖拽事件，实现拖拽到窗口上传图片
initDrag()

//监听复制粘贴事件，实现粘贴上传图片
document.addEventListener('paste', function (e) {
  let photo = null
  if (e.clipboardData.files[0]) {
    photo = e.clipboardData.files[0]
  } else if (e.clipboardData.items[0] && e.clipboardData.items[0].getAsFile()) {
    photo = e.clipboardData.items[0].getAsFile()
  }

  if (photo != null) {
    uploadImage(photo)
  }
})

function initDrag() {
  var file = null
  var obj = $("textarea[name=text]")[0]
  obj.ondragenter = function (ev) {
    if (ev.target.className === 'common-editor-inputer') {
      $.message({
        message: chrome.i18n.getMessage("picDrag"),
        autoClose: false
      })
      $('body').css('opacity', 0.3)
    }
    ev.dataTransfer.dropEffect = 'copy'
  }
  obj.ondragover = function (ev) {
    ev.preventDefault()
    ev.dataTransfer.dropEffect = 'copy'
  }
  obj.ondrop = function (ev) {
    $('body').css('opacity', 1)
    ev.preventDefault()
    var files = ev.dataTransfer.files || ev.target.files
    for (var i = 0; i < files.length; i++) {
      file = files[i]
    }
    uploadImage(file)
  }
  obj.ondragleave = function (ev) {
    ev.preventDefault()
    if (ev.target.className === 'common-editor-inputer') {
      $.message({
        message: chrome.i18n.getMessage("picCancelDrag")
      })
      $('body').css('opacity', 1)
    }
  }
}

// v0.25+ API: 不再需要relistNow，图片直接通过Markdown链接插入到content
function uploadImage(file) {
  $.message({
    message: chrome.i18n.getMessage("picUploading"),
    autoClose: false
  });
    const reader = new FileReader();
    reader.onload = function(e) {
      const base64String = e.target.result.split(',')[1];
      uploadImageNow(base64String, file);
    };
    reader.onerror = function(error) {
      console.error('Error reading file:', error);
    };
    reader.readAsDataURL(file);
};

function uploadImageNow(base64String, file) {
  get_info(function(info) {
    if (info.status) {
      let old_name = file.name.split('.');
      let file_ext = file.name.split('.').pop();
      let now = dayjs().format('YYYYMMDDHHmmss');
      let new_name = old_name[0] + '_' + now + '.' + file_ext;
      var hideTag = info.hidetag
      var showTag = info.showtag
      var nowTag = $("textarea[name=text]").val().match(/(#[^\s#]+)/)
      var sendvisi = info.memo_lock || ''
      if(nowTag){
        if(nowTag[1] == showTag){
          sendvisi = 'PUBLIC'
        }else if(nowTag[1] == hideTag){
          sendvisi = 'PRIVATE'
        }
      }
      const data = {
        content: base64String,
        visibility: sendvisi,
        filename: new_name,
        type: file.type
      };
      // v0.25+ API: resources → attachments
      var upAjaxUrl = info.apiUrl + 'api/v1/attachments';
      $.ajax({
        url: upAjaxUrl,
        data: JSON.stringify(data),
        type: 'post',
        cache: false,
        processData: false,
        contentType: 'application/json',
        dataType: 'json',
        headers: { 'Authorization': 'Bearer ' + info.apiTokens },
        success: function (data) {
          console.log('✅ 上传附件 - 成功:', data);
          // 0.25 版本+ 返回体结构保持一致
          if (data.name) {
            // 构建图片访问URL
            // v0.25+ API: 附件URL格式 /file/{attachmentName}/{filename}
            var fileId = data.filename || data.name.split('/').pop();
            var imageUrl = info.apiUrl + 'file/' + data.name + '/' + fileId;
            
            console.log('📎 附件URL:', imageUrl);
            console.log('📎 附件类型:', data.type);
            
            // 根据文件类型在输入框中插入不同的Markdown链接
            var insertText = '';
            if (data.type && data.type.startsWith('image/')) {
              // 图片类型：插入Markdown图片语法
              insertText = `![${new_name}](${imageUrl})`;
            } else {
              // 其他文件：插入Markdown链接语法
              insertText = `[${new_name}](${imageUrl})`;
            }
            
            // 在输入框光标位置插入链接
            var textarea = $("textarea[name=text]")[0];
            var startPos = textarea.selectionStart;
            var endPos = textarea.selectionEnd;
            var currentValue = textarea.value;
            
            // 在光标位置插入文本
            var newValue = currentValue.substring(0, startPos) + 
                          insertText + 
                          currentValue.substring(endPos);
            
            textarea.value = newValue;
            
            // 设置光标位置到插入内容之后
            var newCursorPos = startPos + insertText.length;
            textarea.setSelectionRange(newCursorPos, newCursorPos);
            textarea.focus();
            
            // 调整textarea高度
            autoResizeTextarea(textarea);
            
            // 保存更新后的内容到storage
            chrome.storage.sync.set(
              {
                open_action: '',
                open_content: newValue
              },
              function () {
                $.message({
                  message: chrome.i18n.getMessage("picSuccess")
                })
              }
            )
          } else {
            //发送失败 清空open_action（打开时候进行的操作）,同时清空open_content
            chrome.storage.sync.set(
              {
                open_action: '',
                open_content: ''
              },
              function () {
                $.message({
                  message: chrome.i18n.getMessage("picFailed")
                })
              }
            )
          }
        }
      });
    }else {
      $.message({
        message: chrome.i18n.getMessage("placeApiUrl")
      })
    }
  });
}

$('#saveKey').click(function () {
  var apiUrl = $('#apiUrl').val()
  if (apiUrl.length > 0 && !apiUrl.endsWith('/')) {
    apiUrl += '/';
  }
  var apiTokens = $('#apiTokens').val()
  // 设置请求参数 - v0.25+ API
  const settings = {
    async: true,
    crossDomain: true,
    url: apiUrl + 'api/v1/auth/sessions/current',
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + apiTokens
    }
  };

  $.ajax(settings).done(function (response) {
    // v0.25+ 版本从 session.user.name 获取用户信息
    var userName = response.user && response.user.name ? response.user.name : response.name;
    if (userName) {
      // 如果响应包含用户name "users/{id}"，存储 apiUrl 和 apiTokens
      var userid = parseInt(userName.split('/').pop(), 10)
      
      // 同时保存LLM配置
      if (typeof saveLLMConfig === 'function') {
        saveLLMConfig();
      }
      
      chrome.storage.sync.set(
        {
          apiUrl: apiUrl,
          apiTokens: apiTokens,
          userid: userid
        },
        function () {
          $.message({
            message: chrome.i18n.getMessage("saveSuccess")
          });
          $('#blog_info').hide();
        }
      );
    } else {
      // 如果响应不包含用户 ID，显示错误消息
      $.message({
        message: chrome.i18n.getMessage("invalidToken")
      });
    }
  }).fail(function () {
    // 请求失败时显示错误消息
    $.message({
      message: chrome.i18n.getMessage("invalidToken")
    });
  });
});

$('#opensite').click(function () {
  get_info(function (info) {
    chrome.tabs.create({url:info.apiUrl})
  })
})

// 0.23.1版本 GET api/v1/{parent}/tags 接口已移除，参考 https://github.com/usememos/memos/issues/4161 
// v0.25+ API: 使用 /api/v1/memos?filter=creator 替代 /api/v1/users/{id}/memos
$('#tags').click(function () {
  get_info(function (info) {
    if (info.apiUrl) {
      // v0.25+ API: 直接请求memos,API会根据Authorization token返回当前用户的memos
      // 从最近的1000条memo中获取tags,因此不保证获取能全部的
      var tagUrl = info.apiUrl + 'api/v1/memos?pageSize=1000';
      var tagDom = "";
      
      console.log('🔍 标签功能 - 请求URL:', tagUrl);
      
      $.ajax({
        url: tagUrl,
        type: "GET",
        contentType: "application/json",
        dataType: "json",
        headers: { 'Authorization': 'Bearer ' + info.apiTokens },
        success: function (data) {
          console.log('✅ 标签功能 - 响应数据:', data);
          
          // 检查数据有效性
          if (!data.memos || data.memos.length === 0) {
            $.message({ message: chrome.i18n.getMessage("noMemosFound") });
            return;
          }
          
          // 提取并去重所有标签
          const allTags = data.memos.flatMap(memo => memo.tags || []);
          const uniTags = [...new Set(allTags)];
          
          console.log('✅ 标签功能 - 找到标签:', uniTags);
          
          if (uniTags.length === 0) {
            $.message({ message: chrome.i18n.getMessage("noTagsFound") });
            return;
          }
          
          $.each(uniTags, function (_, tag) {
            tagDom += '<span class="item-container">#' + tag + '</span>';
          });
          tagDom += '<svg id="hideTag" class="hidetag" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M78.807 362.435c201.539 314.275 666.962 314.188 868.398-.241 16.056-24.99 13.143-54.241-4.04-62.54-17.244-8.377-40.504 3.854-54.077 24.887-174.484 272.338-577.633 272.41-752.19.195-13.573-21.043-36.874-33.213-54.113-24.837-17.177 8.294-20.06 37.545-3.978 62.536z" fill="#fff"/><path d="M894.72 612.67L787.978 494.386l38.554-34.785 106.742 118.251-38.554 34.816zM635.505 727.51l-49.04-147.123 49.255-16.41 49.054 147.098-49.27 16.435zm-236.18-12.001l-49.568-15.488 43.29-138.48 49.557 15.513-43.28 138.455zM154.49 601.006l-38.743-34.565 95.186-106.732 38.763 34.566-95.206 106.731z" fill="#fff"/></svg>'
          $("#taglist").html(tagDom).slideToggle(500)
        },
        error: function(xhr, status, error) {
          console.error('❌ 标签功能 - API错误:', {
            status: xhr.status,
            statusText: xhr.statusText,
            response: xhr.responseText,
            error: error
          });
          
          let errorMsg = chrome.i18n.getMessage("apiFailed") || '获取标签失败';
          if (xhr.status === 401) {
            errorMsg = chrome.i18n.getMessage("invalidToken");
          } else if (xhr.status === 404) {
            errorMsg = chrome.i18n.getMessage("apiNotFound");
          }
          
          $.message({ message: errorMsg });
        }
      })
    } else {
      $.message({
        message: chrome.i18n.getMessage("placeApiUrl")
      })
    }
  })
})

$(document).on("click","#hideTag",function () {
  $('#taghide').slideToggle(500)
})

$('#saveTag').click(function () {
  // 保存数据
  chrome.storage.sync.set(
    {
      hidetag: $('#hideInput').val(),
      showtag: $('#showInput').val()
    },
    function () {
      $.message({
        message: chrome.i18n.getMessage("saveSuccess")
      })
      $('#taghide').hide()
    }
  )
})

$('#lock').click(function () {
  $("#lock-wrapper").toggleClass( "!hidden", 1000 );
})

$(document).on("click",".item-lock",function () {
  $("#lock-wrapper").toggleClass( "!hidden", 1000 );
  $("#lock-now").text($(this).text())
    _this = $(this)[0].dataset.type;
    chrome.storage.sync.set(
      {memo_lock: _this}
    )
})

// v0.25+ API: 搜索功能使用新的 filter 格式
$('#search').click(function () {
  get_info(function (info) {
  const pattern = $("textarea[name=text]").val()
  // v0.25+ API: 使用 filter 进行搜索
  // API会根据Authorization token自动返回当前用户的memos,无需在filter中指定creator
  
  // 转义CEL表达式中的特殊字符
  // 需要转义：反斜杠\、单引号'、换行符\n、回车符\r、制表符\t
  const escapedPattern = pattern
    .replace(/\\/g, '\\\\')  // 反斜杠必须先转义
    .replace(/'/g, "\\'")     // 转义单引号
    .replace(/\n/g, '\\n')    // 转义换行符
    .replace(/\r/g, '\\r')    // 转义回车符
    .replace(/\t/g, '\\t');   // 转义制表符
  
  var filterExpr = `visibility in ['PUBLIC','PROTECTED'] && content.contains('${escapedPattern}')`;
  var filter = "?filter=" + encodeURIComponent(filterExpr);
  if (info.status) {
    $("#randomlist").html('').hide()
    var searchDom = ""
    if(pattern){
      console.log('🔍 搜索功能 - 搜索关键词:', pattern);
      console.log('🔍 搜索功能 - 请求URL:', info.apiUrl+"api/v1/memos"+filter);
      
      $.ajax({
        url:info.apiUrl+"api/v1/memos"+filter,
        type:"GET",
        contentType:"application/json",
        dataType:"json",
        headers : {'Authorization':'Bearer ' + info.apiTokens},
        success: function(data){
          console.log('✅ 搜索功能 - 响应数据:', data);
          
          if (!data.memos || data.memos.length === 0) {
            $.message({ message: chrome.i18n.getMessage("noSearchResults") });
            return;
          }
          
          let searchData = data.memos
          console.log('✅ 搜索功能 - 找到结果数:', searchData.length);
          if(searchData.length == 0){
            $.message({
              message: chrome.i18n.getMessage("searchNone")
            })
          }else{
            for(var i=0;i < searchData.length;i++){
              var memosID = searchData[i].name.split('/').pop();
              searchDom += '<div class="random-item"><div class="random-time"><span id="random-link" data-uid="'+memosID+'"><svg class="icon" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M864 640a32 32 0 0 1 64 0v224.096A63.936 63.936 0 0 1 864.096 928H159.904A63.936 63.936 0 0 1 96 864.096V159.904C96 124.608 124.64 96 159.904 96H384a32 32 0 0 1 0 64H192.064A31.904 31.904 0 0 0 160 192.064v639.872A31.904 31.904 0 0 0 192.064 864h639.872A31.904 31.904 0 0 0 864 831.936V640zm-485.184 52.48a31.84 31.84 0 0 1-45.12-.128 31.808 31.808 0 0 1-.128-45.12L815.04 166.048l-176.128.736a31.392 31.392 0 0 1-31.584-31.744 32.32 32.32 0 0 1 31.84-32l255.232-1.056a31.36 31.36 0 0 1 31.584 31.584L924.928 388.8a32.32 32.32 0 0 1-32 31.84 31.392 31.392 0 0 1-31.712-31.584l.736-179.392L378.816 692.48z" fill="#666" data-spm-anchor-id="a313x.7781069.0.i12" class="selected"/></svg></span><span id="random-delete" data-name="'+searchData[i].name+'" data-uid="'+memosID+'"><svg class="icon" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M224 322.6h576c16.6 0 30-13.4 30-30s-13.4-30-30-30H224c-16.6 0-30 13.4-30 30 0 16.5 13.5 30 30 30zm66.1-144.2h443.8c16.6 0 30-13.4 30-30s-13.4-30-30-30H290.1c-16.6 0-30 13.4-30 30s13.4 30 30 30zm339.5 435.5H394.4c-16.6 0-30 13.4-30 30s13.4 30 30 30h235.2c16.6 0 30-13.4 30-30s-13.4-30-30-30z" fill="#666"/><path d="M850.3 403.9H173.7c-33 0-60 27-60 60v360c0 33 27 60 60 60h676.6c33 0 60-27 60-60v-360c0-33-27-60-60-60zm-.1 419.8l-.1.1H173.9l-.1-.1V464l.1-.1h676.2l.1.1v359.7z" fill="#666"/></svg></span>'+dayjs(searchData.createTime).fromNow()+'</div><div class="random-content">'+searchData[i].content.replace(/!\[.*?\]\((.*?)\)/g,' <img class="random-image" src="$1"/> ').replace(/\[(.*?)\]\((.*?)\)/g,' <a href="$2" target="_blank">$1</a> ')+'</div>'
              if(searchData[i].resources && searchData[i].resources.length > 0){
                var resources = searchData[i].resources;
                for(var j=0;j < resources.length;j++){
                  var restype = resources[j].type.slice(0,5);
                  var resexlink = resources[j].externalLink
                  var resLink = '',fileId=''
                  if(resexlink){
                    resLink = resexlink
                  }else{
                    fileId = resources[j].publicId || resources[j].filename
                    resLink = info.apiUrl+'file/'+resources[j].name+'/'+fileId
                }
                  if(restype == 'image'){
                    searchDom += '<img class="random-image" src="'+resLink+'"/>'
                  }
                  if(restype !== 'image'){
                    searchDom += '<a target="_blank" rel="noreferrer" href="'+resLink+'">'+resources[j].filename+'</a>'
                  }
                }
              }
              searchDom += '</div>'
            }
            window.ViewImage && ViewImage.init('.random-image')
            $("#randomlist").html(searchDom).slideDown(500);
          }
        },
        error: function(xhr, status, error) {
          console.error('❌ 搜索功能 - API错误:', {
            status: xhr.status,
            statusText: xhr.statusText,
            response: xhr.responseText,
            error: error
          });
          
          let errorMsg = chrome.i18n.getMessage("apiFailed") || '搜索失败';
          if (xhr.status === 401) {
            errorMsg = chrome.i18n.getMessage("invalidToken");
          } else if (xhr.status === 404) {
            errorMsg = chrome.i18n.getMessage("apiNotFound");
          }
          
          $.message({ message: errorMsg });
        }
      });
    }else{
      $.message({
        message: chrome.i18n.getMessage("searchNow")
      })
    }
  } else {
    $.message({
      message: chrome.i18n.getMessage("placeApiUrl")
    })
  }
})
})

// v0.25+ API: 随机功能使用新的 filter 格式
$('#random').click(function () {
  get_info(function (info) {
    // v0.25+ API: 使用 filter 进行过滤
    // API会根据Authorization token自动返回当前用户的memos,无需在filter中指定creator
    var filterExpr = `visibility in ['PUBLIC','PROTECTED']`;
    var filter = "?filter=" + encodeURIComponent(filterExpr);
    if (info.status) {
      $("#randomlist").html('').hide()
      var randomUrl = info.apiUrl + "api/v1/memos" + filter;
      
      console.log('🔍 随机功能 - 请求URL:', randomUrl);
      
      $.ajax({
        url:randomUrl,
        type:"GET",
        contentType:"application/json",
        dataType:"json",
        headers : {'Authorization':'Bearer ' + info.apiTokens},
        success: function(data){
          console.log('✅ 随机功能 - 响应数据:', data);
          
          if (!data.memos || data.memos.length === 0) {
            $.message({ message: chrome.i18n.getMessage("noMemosFound") });
            return;
          }
          
          console.log('✅ 随机功能 - Memos总数:', data.memos.length);
          
          let randomNum = Math.floor(Math.random() * (data.memos.length));
          var randomData = data.memos[randomNum]
          
          console.log('✅ 随机功能 - 随机选择第', randomNum + 1, '条');
          randDom(randomData)
        },
        error: function(xhr, status, error) {
          console.error('❌ 随机功能 - API错误:', {
            status: xhr.status,
            statusText: xhr.statusText,
            response: xhr.responseText,
            error: error
          });
          
          let errorMsg = chrome.i18n.getMessage("apiFailed") || '获取随机 memo 失败';
          if (xhr.status === 401) {
            errorMsg = chrome.i18n.getMessage("invalidToken");
          } else if (xhr.status === 404) {
            errorMsg = chrome.i18n.getMessage("apiNotFound");
          }
          
          $.message({ message: errorMsg });
        }
      })
    } else {
      $.message({
        message: chrome.i18n.getMessage("placeApiUrl")
      })
    }
  })
})

function randDom(randomData){
  get_info(function (info) {
  var memosID = randomData.name.split('/').pop();
  var randomDom = '<div class="random-item"><div class="random-time"><span id="random-link" data-uid="'+memosID+'"><svg class="icon" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M864 640a32 32 0 0 1 64 0v224.096A63.936 63.936 0 0 1 864.096 928H159.904A63.936 63.936 0 0 1 96 864.096V159.904C96 124.608 124.64 96 159.904 96H384a32 32 0 0 1 0 64H192.064A31.904 31.904 0 0 0 160 192.064v639.872A31.904 31.904 0 0 0 192.064 864h639.872A31.904 31.904 0 0 0 864 831.936V640zm-485.184 52.48a31.84 31.84 0 0 1-45.12-.128 31.808 31.808 0 0 1-.128-45.12L815.04 166.048l-176.128.736a31.392 31.392 0 0 1-31.584-31.744 32.32 32.32 0 0 1 31.84-32l255.232-1.056a31.36 31.36 0 0 1 31.584 31.584L924.928 388.8a32.32 32.32 0 0 1-32 31.84 31.392 31.392 0 0 1-31.712-31.584l.736-179.392L378.816 692.48z" fill="#666" data-spm-anchor-id="a313x.7781069.0.i12" class="selected"/></svg></span><span id="random-delete" data-uid="'+memosID+'" data-name="'+randomData.name+'"><svg class="icon" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M224 322.6h576c16.6 0 30-13.4 30-30s-13.4-30-30-30H224c-16.6 0-30 13.4-30 30 0 16.5 13.5 30 30 30zm66.1-144.2h443.8c16.6 0 30-13.4 30-30s-13.4-30-30-30H290.1c-16.6 0-30 13.4-30 30s13.4 30 30 30zm339.5 435.5H394.4c-16.6 0-30 13.4-30 30s13.4 30 30 30h235.2c16.6 0 30-13.4 30-30s-13.4-30-30-30z" fill="#666"/><path d="M850.3 403.9H173.7c-33 0-60 27-60 60v360c0 33 27 60 60 60h676.6c33 0 60-27 60-60v-360c0-33-27-60-60-60zm-.1 419.8l-.1.1H173.9l-.1-.1V464l.1-.1h676.2l.1.1v359.7z" fill="#666"/></svg></span>'+dayjs(randomData.createTime).fromNow()+'</div><div class="random-content">'+randomData.content.replace(/!\[.*?\]\((.*?)\)/g,' <img class="random-image" src="$1"/> ').replace(/\[(.*?)\]\((.*?)\)/g,' <a href="$2" target="_blank">$1</a> ')+'</div>'
  if(randomData.resources && randomData.resources.length > 0){
    var resources = randomData.resources;
    for(var j=0;j < resources.length;j++){
      var restype = resources[j].type.slice(0,5);
      var resexlink = resources[j].externalLink
      var resLink = '',fileId=''
      if(resexlink){
        resLink = resexlink
      }else{
        fileId = resources[j].publicId || resources[j].filename
        resLink = info.apiUrl+'file/'+resources[j].name+'/'+fileId
      }
      if(restype == 'image'){
        randomDom += '<img class="random-image" src="'+resLink+'"/>'
      }
      if(restype !== 'image'){
        randomDom += '<a target="_blank" rel="noreferrer" href="'+resLink+'">'+resources[j].filename+'</a>'
      }
    }
  }
  randomDom += '</div>'
  window.ViewImage && ViewImage.init('.random-image')
  $("#randomlist").html(randomDom).slideDown(500);
  })
}

$(document).on("click","#random-link",function () {
  var memoUid = $("#random-link").data('uid');
  get_info(function (info) {
    chrome.tabs.create({url:info.apiUrl+"m/"+memoUid})
  })
})

$(document).on("click","#random-delete",function () {
get_info(function (info) {
  // var memoUid = $("#random-delete").data('uid');
  var memosName = $("#random-delete").data('name');
  var deleteUrl = info.apiUrl+'api/v1/'+memosName
  $.ajax({
    url:deleteUrl,
    type:"PATCH",
    data:JSON.stringify({
      'state': "ARCHIVED",
      'updateMask': ['state']
    }),
    contentType:"application/json",
    dataType:"json",
    headers : {'Authorization':'Bearer ' + info.apiTokens},
    success: function(result){
          $("#randomlist").html('').hide()
              $.message({
                message: chrome.i18n.getMessage("archiveSuccess")
              })
  },error:function(err){//清空open_action（打开时候进行的操作）,同时清空open_content
              $.message({
                message: chrome.i18n.getMessage("archiveFailed")
              })
          }
  })
})
})

$(document).on("click",".item-container",function () {
  var tagHtml = $(this).text()+" "
  add(tagHtml);
})

$('#newtodo').click(function () {
  var tagHtml = "\n- [ ] "
  add(tagHtml);
})

$('#getlink').click(function () {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    var linkHtml = " ["+tab.title+"]("+tab.url+") "
    if(tab.url){
      add(linkHtml);
    }else{
      $.message({
        message: chrome.i18n.getMessage("getTabFailed")
      })
    }
  })
})

$('#upres').click(async function () {
  $('#inFile').click()
})

$('#inFile').on('change', function(data){
  var fileVal = $('#inFile').val();
  var file = null
  if(fileVal == '') {
    return;
  }
  file= this.files[0];
  uploadImage(file)
});

function add(str) {
  var tc = document.getElementById("content");
  var tclen = tc.value.length;
  tc.focus();
  if(typeof document.selection != "undefined"){
    document.selection.createRange().text = str;
  }else{
    tc.value = 
      tc.value.substr(0, tc.selectionStart) +
      str +
      tc.value.substring(tc.selectionStart, tclen);
  }
  // 插入内容后调整高度
  autoResizeTextarea(tc);
}

$('#blog_info_edit').click(function () {
  $('#blog_info').slideToggle()
})

$('#content_submit_text').click(function () {
  var contentVal = $("textarea[name=text]").val()
  if(contentVal){
    sendText()
  }else{
    $.message({
      message: chrome.i18n.getMessage("placeContent")
    })
  }
})

function getOne(memosId){
  get_info(function (info) {
  if (info.apiUrl) {
    $("#randomlist").html('').hide()
        var getUrl = info.apiUrl+'api/v1/'+memosId
        $.ajax({
          url:getUrl,
          type:"GET",
          contentType:"application/json",
          dataType:"json",
          headers : {'Authorization':'Bearer ' + info.apiTokens},
          success: function(data){
            randDom(data)
          }
        })
  } else {
    $.message({
      message: chrome.i18n.getMessage("placeApiUrl")
    })
  }
  })
}

function sendText() {
  get_info(function (info) {
    if (info.status) {
      $.message({
        message: chrome.i18n.getMessage("memoUploading")
      })
      //$("#content_submit_text").attr('disabled','disabled');
      let content = $("textarea[name=text]").val()
      var hideTag = info.hidetag
      var showTag = info.showtag
      var nowTag = $("textarea[name=text]").val().match(/(#[^\s#]+)/)
      var sendvisi = info.memo_lock || ''
      if(nowTag){
        if(nowTag[1] == showTag){
          sendvisi = 'PUBLIC'
        }else if(nowTag[1] == hideTag){
          sendvisi = 'PRIVATE'
        }
      }
      
      console.log('📝 保存Memo - 请求URL:', info.apiUrl+'api/v1/memos');
      console.log('📝 保存Memo - Visibility:', sendvisi);
      console.log('📝 保存Memo - Content长度:', content.length);
      console.log('📝 保存Memo - Token前缀:', info.apiTokens ? info.apiTokens.substring(0, 10) + '...' : 'undefined');
      
      $.ajax({
        url:info.apiUrl+'api/v1/memos',
        type:"POST",
        data:JSON.stringify({
          'content': content,
          'visibility': sendvisi
        }),
        contentType:"application/json",
        dataType:"json",
        headers : {'Authorization':'Bearer ' + info.apiTokens},
        success: function(data){
          console.log('✅ 保存Memo - 成功:', data);
          // v0.25+ API: 图片已通过Markdown链接直接包含在content中，无需单独关联
          getOne(data.name)
          chrome.storage.sync.set(
            { open_action: '', open_content: ''},
            function () {
              $.message({
                message: chrome.i18n.getMessage("memoSuccess")
              })
              //$("#content_submit_text").removeAttr('disabled');
              $("textarea[name=text]").val('')
            }
          )
      },error:function(xhr, status, error){
              console.error('❌ 保存Memo - 错误详情:', {
                status: xhr.status,
                statusText: xhr.statusText,
                response: xhr.responseText,
                error: error
              });
              
              // 清空open_action（打开时候进行的操作）,同时清空open_content
              chrome.storage.sync.set(
                { open_action: '', open_content: ''},
                function () {
                  let errorMsg = chrome.i18n.getMessage("memoFailed");
                  
                  // 提供更详细的错误信息
                  if (xhr.status === 403) {
                    errorMsg = chrome.i18n.getMessage("invalidToken") || 'Token无效或权限不足，请重新配置';
                  } else if (xhr.status === 401) {
                    errorMsg = chrome.i18n.getMessage("invalidToken") || 'Token已过期，请重新配置';
                  } else if (xhr.status === 400) {
                    errorMsg = '请求参数错误，请检查内容格式';
                  } else if (xhr.status === 500) {
                    errorMsg = '服务器错误，请稍后重试';
                  }
                  
                  $.message({
                    message: errorMsg
                  })
                }
              )},
      })
    } else {
      $.message({
        message: chrome.i18n.getMessage("placeApiUrl")
      })
    }
  })
}  
